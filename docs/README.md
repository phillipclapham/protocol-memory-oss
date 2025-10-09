# Protocol Memory - Documentation

**Navigation index for all project documentation**

---

## Deployment

**Cloudflare Pages:**
- [Cloudflare Pages Deployment](deployment/cloudflare-pages.md) - Complete deployment guide with Functions
- [Edge Functions Guide](deployment/edge-functions.md) - Supabase Edge Functions deployment
- [Supabase Configuration](deployment/supabase-config.md) - Database, auth, and RLS setup

---

## Operations

**Support & Maintenance:**
- [Support SQL Queries](operations/support-queries.md) - Database queries for troubleshooting

---

## Session History

**Recent Sessions:**
- [Session 21M Completion](sessions/SESSION_21M_COMPLETION.md) - Edge Function debugging (Bug #1, #2, #5)
- [Session 21N Completion](sessions/SESSION_21N_COMPLETION.md) - UX polish (Bug #3, #4)
- [Session 21M Bugs Analysis](sessions/SESSION_21M_BUGS_ANALYSIS.md) - 4 bugs triaged
- [Session 21N Testing Bugs](sessions/SESSION_21N_TESTING_BUGS.md) - 3 additional bugs found

---

## Quick Links

### Deployment
- **Cloudflare Dashboard**: https://dash.cloudflare.com
- **Supabase Dashboard**: https://supabase.com/dashboard/project/urfuxifxphtqsrkuoifn
- **Production Site**: https://protocolmemory.com

### Development
- **GitHub Repository**: (your-repo-url)
- **Local Dev**: `npm run dev` (port 3000)
- **Build**: `npm run build`
- **Preview**: `npm run preview`

---

## Document Organization

### /deployment
Guides for deploying Protocol Memory to production:
- Cloudflare Pages setup and configuration
- Supabase Edge Functions deployment
- Database migrations and RLS policies
- Environment variable configuration

### /operations
Operational guides for running Protocol Memory:
- Support queries for troubleshooting
- Database maintenance scripts
- Performance monitoring

### /sessions
Historical session documentation:
- Bug fixes and analysis
- Feature implementation notes
- Testing reports
- Completion summaries

---

## Getting Started

**New to deployment?**
1. Start with [Cloudflare Pages Deployment](deployment/cloudflare-pages.md)
2. Then [Supabase Configuration](deployment/supabase-config.md)
3. Finally [Edge Functions Guide](deployment/edge-functions.md)

**Need to troubleshoot?**
1. Check [Support SQL Queries](operations/support-queries.md)
2. Review recent session docs in `/sessions`
3. Check Supabase logs in dashboard

**Working on bugs?**
1. See [Session 21M Bugs Analysis](sessions/SESSION_21M_BUGS_ANALYSIS.md) for patterns
2. Reference previous bug fixes in session docs
3. Follow established debugging workflow

---

## Maintenance

**Keep docs up to date:**
- Update deployment guides when infrastructure changes
- Add new support queries as patterns emerge
- Archive session docs in project_memory/historical when complete
- Consolidate related docs to avoid duplication

**Document standards:**
- Clear titles with purpose statement
- Updated dates on all docs
- Quick start sections for common tasks
- Troubleshooting sections with solutions
- Important URLs and references

---

**Last updated**: Session 21O (October 9, 2025)
