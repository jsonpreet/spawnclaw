"use client";

import { useState } from "react";
import Link from "next/link";
import { Footer } from "@/components/Footer";

export default function FaqPage() {
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  const faqs = [
    {
      q: "Do I need to provide my own AI API keys?",
      a: "No. SpawnClaw provides and manages the AI models for you. You don't need to connect OpenAI, Claude, or any third-party API keys. Your package already includes AI usage credits, and all model access is handled securely by SpawnClaw.",
    },
    {
      q: "What is $SPAWNCLAW?",
      a: "$SPAWNCLAW is the utility token used to access SpawnClaw infrastructure. It is required to: purchase packages, spawn AI agent instances, access platform resources. It is not an investment product or governance token.",
    },
    {
      q: "Do you store or read my chat conversations?",
      a: "No. SpawnClaw does not store or review your chat conversations for training or analytics. Messages are processed in real time to generate responses and are not retained as historical chat logs by the platform.",
    },
    {
      q: "Is my data isolated from other users?",
      a: "Yes. Every SpawnClaw package provisions a dedicated, containerized instance. This means: separate runtime, separate memory, separate environment. Your agent and data are isolated from all other users.",
    },
    {
      q: "How long does a deployment take?",
      a: "Once your package is unlocked, deploying an agent instance takes less than 60 seconds. Our automated pipeline handles the setup instantly.",
    },
    {
      q: "What happens if I delete or reset my instance?",
      a: "When you reset or delete an instance: the runtime environment is destroyed, any agent memory associated with that instance is removed, channel connections are disconnected. A new instance starts fresh.",
    },
    {
      q: "Is SpawnClaw non-custodial with my data?",
      a: "Yes. SpawnClaw is infrastructure, not a data platform. We don't monetize user conversations, don't resell data, and don't train models on your usage.",
    },
    {
      q: "Why does SpawnClaw use a token instead of subscriptions?",
      a: "SpawnClaw is crypto-native and designed for on-chain access. Using a token allows: wallet-based access, pay-as-you-go usage, no subscriptions or credit cards, transparent, permissionless payments.",
    },
    {
      q: "What can I use $SPAWNCLAW for?",
      a: "You can use $SPAWNCLAW to: activate an AI agent package, deploy a new instance, access included AI usage credits, upgrade or refill packages (when available). Nothing else.",
    },
    {
      q: "Is the token tied to AI usage?",
      a: "Yes. Packages purchased with $SPAWNCLAW include a defined amount of AI usage (shown in USD value). AI usage is deducted at real cost.",
    },
    {
      q: "Which tokens can I use to buy packages?",
      a: "We exclusively accept $SPAWNCLAW token. Each instance costs $15 worth of $SPAWNCLAW at current market price. Simply deposit to our treasury address and your balance will be credited automatically.",
    },
    {
      q: "Can I get a refund if I don't use my tokens?",
      a: "No. Token purchases and package activations are final.",
    },
    {
      q: "Is SpawnClaw part of OpenClaw?",
      a: "SpawnClaw is a specialized deployment layer built specifically for the OpenClaw framework. While OpenClaw provides the AI engine, SpawnClaw provides the infrastructure to run it reliably in the real world.",
    },
    {
      q: "Can I move an agent from Telegram to WhatsApp?",
      a: "Yes! You can re-configure your instances at any time from your command center dashboard. Your conversation history and settings are preserved.",
    },
  ];

  return (
    <div className="min-h-screen bg-white">
      <section className="py-20 bg-light-gray border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h1 className="heading-display text-4xl md:text-5xl mb-4 text-dark">
              Frequently Asked Questions
            </h1>
            <p className="text-muted text-lg">
              Everything you need to know about SpawnClaw
            </p>
          </div>
        </div>
      </section>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="space-y-4">
          {faqs.map((faq, i) => (
            <div
              key={i}
              className={`card-hover cursor-pointer ${
                openFaq === i ? "border-highlight ring-1 ring-highlight/10" : ""
              }`}
              onClick={() => setOpenFaq(openFaq === i ? null : i)}
            >
              <div className="flex justify-between items-center">
                <span className="font-bold text-dark">{faq.q}</span>
                <span
                  className={`text-highlight transition-transform duration-300 ${
                    openFaq === i ? "rotate-180" : ""
                  }`}
                >
                  ▼
                </span>
              </div>
              {openFaq === i && (
                <p className="text-muted mt-4 text-sm leading-relaxed">
                  {faq.a}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>

      <section className="py-16 bg-light-gray border-y border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="heading-display text-3xl md:text-4xl mb-4 text-dark">
            Still Have Questions?
          </h2>
          <p className="text-muted text-lg mb-8">
            Can't find the answer you're looking for? Our team is here to help.
          </p>
          <a
            href="mailto:support@spawnclaw.com"
            className="btn-primary text-lg px-8 py-4"
          >
            Contact Us
          </a>
        </div>
      </section>

      <section className="py-16 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <p className="text-muted text-lg mb-6">
            Ready to get started with SpawnClaw?
          </p>
          <Link href="/" className="btn-outline-green text-lg px-8 py-4">
            ← Back to Home
          </Link>
        </div>
      </section>

      <Footer />
    </div>
  );
}
