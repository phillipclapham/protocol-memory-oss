# Protocol Memory

AI memory system that persists context across conversations.

## Current Status

- **v0.1** - Single HTML file with localStorage (shipping tonight)
- **v0.2** - Adding Supabase sync (this weekend)
- **v0.3** - Marketplace for contexts (next week)

## Quick Start

1. Open `index.html` in any browser
2. Fill out your profile, preferences, and active context
3. Generate prompt and paste into any AI
4. Parse the AI's response to update your context
5. Export/import to sync between devices

## Project Structure

```
protocol-memory-app/
├── index.html           # The entire app (for now)
├── project_memory/      # Claude Code context
│   └── projectbrief.md  # Current build focus
└── README.md           # This file
```

## Development

Using Claude Code for implementation with clear handoff docs to maintain focus.

## Deployment

- **Tonight**: Netlify (static hosting)
- **This Weekend**: Netlify + Supabase
- **Future**: Based on scale and cost

## License

MIT - This is for everyone.

---
*Building the bridge between conversations*