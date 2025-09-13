# [!Protocol_Memory] Web App

*The missing layer between humans and AI*

**Live at**: [protocolmemory.com](https://protocolmemory.com)
**Version**: v0.2 (Foundation Sprint in progress)
**Status**: Production app with active development

## What This Is

[!Protocol_Memory] is the world's first AI workspace operating system - a complete memory protocol that maintains continuous relationships with AI across all conversations. It's not just memory, it's the missing layer that makes AI interactions truly continuous.

### Core Innovation

**Progressive Context Loading** - Add contexts without resending your entire base memory

- 80% token savings when switching between work/creative/personal contexts
- This is THE feature that makes Protocol Memory worth at least $15/month
- Changes "I need to explain myself again" to "Add my work context"

### The [!Command] Syntax

Protocol Memory uses its own command language to avoid conflicts with other AI systems:

```
[!quick] - Just the answer, no analysis
[!first] - Strip to fundamental truths
[!creative] - Break patterns, go wild
[!deeper] - Recursive comprehensive analysis
[!breakthrough] - Escape conventional thinking
```

## Current Implementation

### ✅ Working Features

- All 7 core memory tabs (Profile, Preferences, Operations, Active, Inbox, Bus, Status)
- Three-mode UI (Configure, Operate, Relate)
- localStorage persistence with auto-save
- Export/import for manual device sync
- Continuation prompts with token savings display
- Mobile responsive design
- Live deployment via Cloudflare Pages

### 🚧 In Development (Foundation Sprint)

- Supabase backend for cross-device sync
- Authentication with magic links
- Custom contexts system
- AI workspace memory
- Payment integration

## Technical Stack

- **Frontend**: Vanilla HTML/CSS/JavaScript (brutalist design)
- **Storage**: localStorage (current) → Supabase (upcoming)
- **Deployment**: Cloudflare Pages (automatic from GitHub)
- **Philosophy**: The prompt IS the product

## Project Structure

```
/protocol-memory-app/
├── index.html              # Main application
├── css/                    # Modular styles
│   ├── base.css           # Core styles
│   ├── modes.css          # Three-mode UI
│   └── responsive.css     # Mobile optimization
├── js/                     # Modular JavaScript
│   ├── app.js             # Main orchestrator
│   ├── storage.js         # Data persistence
│   ├── prompt-engine.js   # Prompt generation
│   ├── parser.js          # Response parsing
│   └── modes/             # Mode-specific logic
└── project_memory/         # Development documentation
    ├── projectbrief.md    # Core vision & specs
    ├── README.md          # Current development status
    └── next_steps.md      # Active session tracking
```

## Quick Start

### Run Locally

```bash
# Clone the repo
git clone [repo-url]

# Open in browser (no build needed)
open index.html

# That's it - pure HTML/CSS/JS
```

### Deploy Changes

```bash
# Commit to main branch
git add .
git commit -m "type: description"
git push

# Auto-deploys to Cloudflare Pages
```

## Development Protocol

This project uses **session-based development** with Claude Code:

- 30-45 minute focused sessions
- Perfect documentation handoffs
- Continuous context via project_memory
- See `/project_memory/SESSION_PROTOCOL.md` for details

## The Vision

Protocol Memory is becoming the complete workspace OS between humans and AI. Every feature must answer: "Does this improve the human-AI workspace?"

### Business Model

- **Target**: 230 users × $35/month = $8,050 MRR = Freedom
- **Pricing**: $15 Starter, $35 Professional, $60 Team
- **Innovation**: Contexts as capabilities, not just information

## Links & Resources

- **Live App**: [protocolmemory.com](https://protocolmemory.com)
- **Documentation**: See `/project_memory/` for development docs
- **Protocol Memory System**: `/Users/phillipclapham/Documents/Protocol-Memory/`

---

*The missing layer between humans and AI*
*Your AI workspace, everywhere*
*Never explain yourself twice*
