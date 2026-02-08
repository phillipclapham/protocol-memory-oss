# Protocol Memory

*The missing layer between humans and AI*

> **Project Status: Archived (February 2026)**
>
> Protocol Memory was built, launched, and intentionally sunset. The code is open-sourced here as a portfolio piece. All URLs, services, and infrastructure have been taken down. See [Why This Was Sunset](#why-this-was-sunset) below.

---

## What This Was

Protocol Memory was a cognitive operating system for AI relationships. It maintained persistent context across every AI conversation, on any platform, from any device.

**The problem**: Every AI conversation starts from zero. You explain yourself, your preferences, your projects — over and over.

**The solution**: One persistent context that travels with you. Copy it into any AI (Claude, GPT, Gemini, anything), have your conversation, close the loop. Your AI relationships remember you.

---

## Why This Was Sunset

Protocol Memory was built on a specific thesis: that humans and AI should operate as genuine cognitive partners, not as user and tool. The product provided infrastructure for that partnership — persistent identity, cognitive toolkits, continuity loops, conversation seeds that adapt to your energy levels.

The market showed us something important: **most people don't want partnership with AI. They want servitude from it.**

The rise of products like OpenClaw confirmed a pattern we'd been observing — the dominant market demand is for AI as an obedient assistant (the "Jarvis" model), not AI as a thinking partner. People want answers, not co-thinking. They want to outsource cognition, not develop it.

This isn't a criticism — it's a strategic observation. Products that require philosophical buy-in from their users lose to products that just work. Protocol Memory required users to invest in a fundamentally different relationship with AI, and that's not what the mass market is looking for.

The methodology behind Protocol Memory — the partnership approach, the cognitive tools, the continuity architecture — continues to be used privately. It just isn't a product.

---

## What Was Built

This represents ~6 months of solo development across 7 phases and 50+ focused sessions.

### Core Platform
- **Eight-section cognitive profile** stored as JSON (Identity, Thinking Style, Settings, Workspace, Commands, Session Notes, Current State, Relationship)
- **Three-mode UI**: Configure, Operate, Relate
- **Multiple profiles** with full data isolation
- **Hybrid localStorage/Supabase sync** (offline-first architecture)
- **Profile history** with snapshot/restore (time travel through your AI relationship)
- **Public profiles** with controlled visibility
- **Site integration library** for embedding live profile data

### AI Chat Integration
- **Four providers**: Claude, OpenAI, Gemini, OpenRouter
- **BYOK** (bring your own key) for all providers
- **Tool system**: web search, URL fetch
- **Voice I/O** with free and pro tiers
- **File support**: images, PDFs, code
- **Automatic context injection** — your profile loaded into every conversation

### Cognitive Architecture
- **Contexts system** — reusable prompt modules with `[!command]` activation syntax
- **Conversation seeds** — tasks/notes with energy awareness and urgency markers
- **Cognitive baseline** — built-in analytical thinking (first principles, ordered effects, temporal analysis)
- **Cognitive toolkit** — stackable commands (`[!creative]`, `[!deeper]`, `[!breakthrough]`, `[!audit]`)
- **Cognitive modes** — eight thinking styles (Executive, Creative, Debugger, Sparring, Zen, Mad Scientist, Teacher, Translator)
- **D-Wrap flow** — structured conversation → profile update loop

### Product Infrastructure
- **Stripe payments** ($9.99/mo, $99/yr)
- **Onboarding wizard** with optional depth
- **Help system** with feature deep-dives
- **284 CSS design tokens**, full dark mode
- **Plausible analytics** (privacy-focused)

---

## Tech Stack

- **Frontend**: Vanilla JavaScript, modular architecture (no framework)
- **Styling**: CSS custom properties, dark mode
- **Backend**: Supabase (auth, database, edge functions)
- **Payments**: Stripe
- **Analytics**: Plausible
- **Hosting**: Cloudflare Pages
- **Build**: Vite

---

## Philosophy

We didn't design Protocol Memory. We discovered it.

Every feature fought for existence. We removed 15 commands to find 5 that matter. Cut 60% of preferences to find 6 that work. The prompt IS the product — everything else is machinery to generate it.

The goal was to become invisible infrastructure. As essential as spell-check. As natural as switching browser tabs. The missing layer nobody remembers was missing.

The market told us it prefers to forget.

---

*Built by [Phillip Clapham](https://phillipclapham.com) in partnership with Claude (Anthropic). Solo dev, vanilla JS, no framework — just the problem and the code.*
