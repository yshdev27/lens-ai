import {
  ScanLine,
  FileText,
  Search,
  BookOpen,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
function tile(
  id: number,
  title: string,
  description: string,
  Icon: typeof FileText,
  filename: string,
  example: string,
) {
  return {
    id,
    title,
    description,
    content: (
      <div className="relative flex w-full min-h-64 flex-1 items-center justify-center overflow-hidden bg-[radial-gradient(var(--border)_1px,transparent_1px)] bg-[size:15px_15px]">
        <div className="absolute rounded-full border border-secondary/20 size-56 animate-pulse" />
        <div className="absolute rounded-full border border-secondary/10 size-80" />
        <div className="relative w-4/5 max-w-xs rounded-2xl border shadow-lg bg-background p-5 transition-transform duration-500 hover:-translate-y-2">
          <Icon className="text-secondary mb-5" size={30} />
          <div className="text-xs font-medium text-muted-foreground">
            {filename}
          </div>
          <p className="mt-2 font-medium tracking-tight">{example}</p>
        </div>
      </div>
    ),
  };
}
const steps = [
  [
    "Add your files",
    "Upload a PDF with selectable text or a TXT file. You can search across several documents at once.",
    "library",
  ],
  [
    "Ask a question",
    "Include the topic and any relevant dates or names. Each question stands on its own.",
    "question",
  ],
  [
    "Open the source",
    "Expand a numbered citation to see the words Lens used. Check the original page for exceptions.",
    "answer",
  ],
  [
    "Replace a document",
    "Upload a revision with the same name. Confirm the change and ask again to see the latest terms.",
    "revision",
  ],
];
const faq = [
  [
    "Which files can I upload?",
    "Lens accepts UTF-8 text files and PDFs with selectable text, up to 20 MB each. PDFs may have up to 500 pages. A separate 1,000-passage limit applies to dense files.",
  ],
  [
    "Can Lens read tables and scans?",
    "Lens groups PDF text by its position on the page. Merged cells, multiple columns and tables split across pages can be read out of order. Verify figures in the original. Image-only scans need OCR first.",
  ],
  [
    "What if the answer is missing?",
    "Lens asks the model to decline questions without enough evidence. It checks that each quote appears in the cited passage. A matching quote can still be misinterpreted, so verify important decisions.",
  ],
  [
    "Who processes my files?",
    "The hosted version stores extracted text and search vectors in Supabase. OpenAI processes the text for embeddings and receives your question and selected passages for answers. Only upload material you are allowed to process this way. The offline preview uses keyword matching.",
  ],
  [
    "What happens when I upload a new version?",
    "Use the same filename and confirm replacement. If indexing fails, the previous version remains searchable. A different name adds a separate document.",
  ],
  [
    "What does deleting a file remove?",
    "Deletion removes its text and vectors from active search and clears the conversation in this tab. Other open tabs, database backups and provider records may retain copies. Lens does not save original PDFs or a server-side chat archive.",
  ],
];
export const siteConfig = {
  nav: {
    links: ["Overview", "How it works", "Privacy", "FAQ"].map((name, id) => ({
      name,
      id,
      href: "#" + ["bento", "features", "growth", "faq"][id],
    })),
  },
  hero: {
    badgeIcon: <ScanLine size={16} className="text-secondary" />,
    badge: "Document chat with page citations",
    title: "Ask your documents. Check the source.",
    description:
      "Search across PDFs and text files in plain English. Open a citation to see the exact passage behind each answer.",
    cta: {
      primary: { href: "/signup/", text: "Get started" },
      secondary: { href: "#demo", text: "View demo" },
    },
  },
  bentoSection: {
    title: "From a question to a page number",
    description:
      "Follow a refund policy from the first upload to the latest revision.",
    items: [
      tile(
        1,
        "One place to search",
        "Ask across the files in your workspace without opening them one at a time.",
        FileText,
        "Policy.pdf · Terms.txt",
        "2 documents indexed",
      ),
      tile(
        2,
        "Search by wording and meaning",
        "Lens combines keyword matches and semantic search to find relevant passages.",
        Search,
        "Your question",
        "How long do I have to request a refund?",
      ),
      tile(
        3,
        "See the original wording",
        "Each numbered citation opens an excerpt with its filename and page number.",
        BookOpen,
        "[1] Policy.pdf · Page 2",
        "“The refund window is 30 days.”",
      ),
      tile(
        4,
        "Keep answers current",
        "Replacing a document removes its earlier passages from search once the new version is ready.",
        RefreshCw,
        "Policy.pdf · Revised page 2",
        "“The refund window is 45 days.”",
      ),
    ],
  },
  featureSection: {
    title: "How Lens works",
    description: "See the steps in a sample workspace with local excerpts.",
    items: steps.map(([title, content, file], id) => ({
      id: id + 1,
      title,
      content,
      image: "/" + file + ".png",
    })),
  },
  growthSection: {
    title: "Control what Lens can search",
    description: "Your account determines which files a question can reach.",
    items: [
      tile(
        5,
        "Account-scoped search",
        "The server checks your session before listing, searching or changing documents.",
        ShieldCheck,
        "Workspace access",
        "Only files linked to your account",
      ),
      tile(
        6,
        "Delete the search data too",
        "Deleting a document removes its passages and embeddings from the active database.",
        Trash2,
        "Policy.pdf · Deleted",
        "Removed from search",
      ),
    ],
  },
  faqSection: {
    title: "Frequently asked questions",
    description:
      "File limits, data handling and what to check before relying on an answer.",
    faQitems: faq.map(([question, answer]) => ({ question, answer })),
  },
  ctaSection: {
    title: "What’s in your documents?",
    button: { href: "/signup/", text: "Create a workspace" },
    subtext: "Start with a PDF or text file.",
    backgroundImage: "/agent-cta-background.png",
  },
  footerLinks: [
    ["Product", "Overview", "#bento", "How it works", "#features"],
    ["Workspace", "Sign in", "/login/", "Get started", "/signup/"],
    ["Help", "Privacy", "#growth", "FAQ", "#faq"],
  ].map(([title, a, b, c, d]) => ({
    title,
    links: [
      { id: 1, title: a, url: b },
      { id: 2, title: c, url: d },
    ],
  })),
};
