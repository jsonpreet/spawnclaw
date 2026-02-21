import Link from "next/link";

export function Footer() {
  return (
    <footer className="bg-light-gray border-t border-border py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row justify-between items-center gap-8">
          <div className="flex items-center gap-2">
            <Link href="/" className="flex items-center gap-2 group">
              <img
                src="/logo.png"
                alt="SpawnClaw Logo"
                className="w-8 h-8 group-hover:scale-105 transition-transform"
              />
              <span className="text-2xl font-display font-bold tracking-tighter text-dark">
                Spawn
                <span className="text-highlight group-hover:text-highlight-hover transition-colors">
                  Claw
                </span>
              </span>
            </Link>
          </div>
          <div className="flex gap-10">
            <Link
              href="/#pricing"
              className="text-sm font-bold text-muted hover:text-highlight transition-colors"
            >
              Pricing
            </Link>
            <Link
              href="/#services"
              className="text-sm font-bold text-muted hover:text-highlight transition-colors"
            >
              Services
            </Link>
            <Link
              href="/#how-it-works"
              className="text-sm font-bold text-muted hover:text-highlight transition-colors"
            >
              How It Works
            </Link>
            <Link
              href="/faq"
              className="text-sm font-bold text-muted hover:text-highlight transition-colors"
            >
              FAQ
            </Link>
            <Link
              href="/#contact"
              className="text-sm font-bold text-muted hover:text-highlight transition-colors"
            >
              Contact
            </Link>
            <Link
              href="/terms"
              className="text-sm font-bold text-muted hover:text-highlight transition-colors"
            >
              Terms
            </Link>
            <Link
              href="/privacy"
              className="text-sm font-bold text-muted hover:text-highlight transition-colors"
            >
              Privacy
            </Link>
          </div>
          <div className="text-muted text-sm font-medium">
            © {new Date().getFullYear()} SpawnClaw. AI Agent Infrastructure.
          </div>
        </div>
      </div>
    </footer>
  );
}
