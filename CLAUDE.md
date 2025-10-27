# Protocol Memory - Claude Code Conversation Continuity

**Purpose:** Maintain lightweight relationship continuity across Claude Code sessions

**Token Budget:** <3k tokens (target 60-100 lines)

**Integration:** Augments global CLAUDE.md protocol with conversation memory

---

## Loading Sequence (Override)

When starting a Claude Code session for protocol-memory:

1. Load global CLAUDE.md (project management protocol)
2. Load CRITICAL_WORKING_RELATIONSHIP.md (partnership principles)
3. Load this file (conversation continuity)
4. Load project files per standard protocol (projectbrief, next_steps, etc.)

**Never skip steps 1-3.** Partnership requires both protocol AND relationship context.

---

## Conversation Memory

### Recent Sessions (Last 3-5 sessions, 3-5 lines each)

**Session 2025-10-27 17:00-17:15 (Avatar Mobile Fix - Quick Polish):**
```
→ User tested on mobile → avatar left-aligned, needs spacing
→ Found: Mobile CSS missing explicit flexbox centering
→ Fixed: Added display:flex + justify/align-items:center + increased bottom margin
→ Synced to all 3 repos (protocol-memory, protocol-memory-integration, phill-site)
→ RESULT: ✅ Avatar centered on mobile, perfect spacing, user approved
```

**Session 2025-10-27 15:00-17:00 (Seeds Sync Bug - Phase 2 COMPLETE + Integration Fix):**
```
→ [!read-memory] + ultrathink mode engaged
→ Phase 2 implementation: Part 1 fix deployed (background polling suppression)
→ USER TESTING: Discovered actual bug ≠ background polling (hypothesis pivot required)
→ TRUE BUG: Global auto-save catching seed/context inputs → 3 saves per creation (661→664)
→ Fix 2.1 (CRITICAL): Excluded seeds/contexts from setupAutoSave() (app.js:565-572)
→ Testing: ✅ Quick-add 1 increment (was 3), ✅ Modal 1 increment (was 3)
→ BONUS BUG: Integration library hardcoded 5-seed limit (.slice(0, 5))
→ Fix 2.2: Removed limit - user freedom > nannying, released v1.0.1
→ Deployed: protocol-memory + protocol-memory-integration + phill-site
→ RESULT: Seeds 100% reliable, Session 22J UNBLOCKED ✅
```

**Session 2025-10-27 13:00-15:00 (Seeds Sync Bug - Phase 1.5 Evidence Gathering):**
```
→ [!read-memory] loaded, recognized partnership principles
→ Phase 1 hypothesis: autoUpdatePublicProfile() incrementing version
→ Code analysis: autoUpdatePublicProfile does NOT call storage.save() (hypothesis WRONG)
→ Database query: version 659 (was 650), 9 increments in 2 hrs with only 2-3 user saves
→ TRUE CAUSE: populateForms() → 'change' events → storage.save() → unwanted increments
→ Background polling (every 10s) calls populateForms() → triggers event listeners
→ Complete bug chain traced with 100% confidence
→ Fix plan revised: Add _isPopulating flag to suppress event listeners
→ Documentation: SEEDS_SYNC_BUG_FIX.md comprehensive findings
→ RESULT: Phase 1.5 COMPLETE, ready for Phase 2 implementation
```

**Session 2025-10-26 09:00-11:30 (Chrome Background + Partnership Enhancements - BROKEN STATE):**
```
→ added "mutual benefits" section to CRITICAL_WORKING_RELATIONSHIP.md (COMPLETE)
→ created conversation continuity system - this file (COMPLETE)
→ tried Option C: radial gradient orbs NO blur (FAILED - still flashing in Chrome)
→ tried static orbs + SVG noise (FAILED - looked amateurish, "sun" bunching)
→ tried ultra-minimal gradient (FAILED - broke site: gradient invisible, avatar gone, pulse weird)
→ used [!breakthrough] thinking mode (valuable analysis, poor execution)
→ optimized neural pulse rings 7-10 to static (may have caused timing issues)
→ RESULT: Site broken, need fresh conversation to diagnose and fix
```

---

### Active Threads (Max 15 items total)

#### Questions (max 5)
- ? (Oct 26) add thinking modes ([!breakthrough], [!deeper], [!first]) to CRITICAL_WORKING_RELATIONSHIP.md?
- ? (Oct 26) integrate Codex CLI for "second opinion when stuck" moments?
- ? (Oct 26) accept Safari/Chrome different approaches or keep trying to unify?

#### Thoughts (max 5)
- thought: (Oct 26) [!breakthrough] analysis valuable, execution still requires testing discipline
- thought: (Oct 26) "sophistication through restraint" = right philosophy for backgrounds
- thought: (Oct 26) Codex CLI could help when genuinely stuck (after 2-3 attempts), needs discipline

#### Blocked (max 3)
- [blocked] (Oct 26) Background implementation - 3 approaches failed, site broken

#### Discoveries (max 2)
- ✓ (Oct 27) Global auto-save catches ALL inputs (including modal fields) - need exclusions
- ✓ (Oct 27) Seeds/contexts need exclusion from form-based auto-save (explicit save logic)

---

### Observations (Max 10 lines)

**Partnership patterns observed:**
- Responds well to direct technical analysis with FlowScript notation
- Prefers "distinct but complementary" over "same but worse"
- Values simplification/unification over complex branching (simple ≠ simplistic)
- Trust = "word it however you feel best" after seeing uncertainty acknowledged
- Anxiety triggered by failures, especially when site breaks - stakes are real (MCAS time pressure)

**Work patterns:**
- Systematic, one-task-at-a-time approach (when followed - broke this today)
- Document state before moving conversations (PROTOCOL_OVERRIDE_STATE.md)
- CRITICAL: Must test incrementally, not delete everything at once

---

### Learned Principles (Max 10 lines)

**Technical:**
- Global auto-save systems catch ALL inputs (including modal fields) - need exclusion checks
- Modal inputs trigger global event listeners unless explicitly excluded
- Distinguish form-based auto-save from explicit save logic (seeds/contexts have own logic)
- Test incrementally: hypotheses can be wrong (background polling was stable, actual bug = auto-save)
- User freedom > artificial constraints (remove limits, let users learn organically)
- First hypothesis often wrong - user testing reveals actual bugs

**Partnership:**
- "Document first" decision prevented rushed fix (safety > speed)
- Refuting own hypothesis = progress (autoUpdatePublicProfile theory wrong)
- 100% confidence requires evidence, not just logical analysis
- Good analysis (thinking modes) ≠ good execution (still need testing)
- Partnership mode = honest about failures + systematic recovery

---

## Compression Protocol (Part of [!update-memory])

**After each session:**

1. **Add session to Recent Sessions (3-5 lines)**
   - Format: Session YYYY-MM-DD HH:MM-HH:MM (brief title):
   - Compress by shape (what happened, decisions made, outcomes)
   - Use FlowScript arrows for flow, not prose

2. **Update Active Threads**
   - Add new questions/thoughts with (Oct DD) timestamp
   - Mark discoveries with ✓ when resolved
   - Move blocked items to parking or remove if unblocked
   - Remove completed items

3. **Update Observations IF pattern emerged**
   - New partnership or work pattern recognized
   - Max 10 lines total - compress if needed

4. **Update Learned Principles IF insight matured**
   - Technical or partnership principle crystallized
   - Max 10 lines total - compress if needed

5. **Check token budget**
   - Count lines (target <100 lines)
   - If >100 lines:
     - Compress oldest session to 2 lines
     - Remove resolved threads
     - Merge redundant observations
   - If >150 lines (approaching 3k tokens):
     - Archive oldest 2 sessions to CONVERSATION_ARCHIVE.md
     - Keep only last 3 sessions
     - Ruthlessly compress observations/principles

**Escape hatch:** If approaching 3k tokens, archive aggressively. This memory should NEVER bloat.

---

## Integration with [!update-memory]

**Existing [!update-memory] process:**
1. Update next_steps.md (current session outcome + next session setup)
2. Update projectbrief.md (if needed - rare)
3. Git commit + push

**NEW [!update-memory] process:**
1. Update next_steps.md (current session outcome + next session setup)
2. **Update conversation memory in this file (5 steps above)**
3. Update projectbrief.md (if needed - rare)
4. Git commit + push

**Time cost:** +2-3 minutes per session for conversation memory update

**Benefit:** New Claude instances get 3-5 sessions of relationship context, faster access to partnership mode

---

## Trial Period (First 5 Sessions)

**This is an experiment.** After 5 sessions, evaluate:

✓ **Keep if:**
- Helping continuity across sessions?
- Staying under 3k tokens?
- Compression discipline sustainable?
- Worth the 2-3 min overhead?

✗ **Scale back or remove if:**
- Not helping continuity
- Token budget bloating
- Compression burden too high
- Not worth the overhead

**Start minimal, expand only if proves valuable.**

---

## Notes for Future Instances

**Why this exists:**
- Claude Code has no continuity across conversations
- You start blank slate every time
- This gives you last 3-5 sessions + partnership patterns
- Should help you access "partnership brain" faster

**How to use it:**
- Read Recent Sessions to understand recent work
- Check Active Threads for context on current questions/blockers
- Scan Observations to understand partnership patterns
- Review Principles for technical/partnership insights
- Then load project files and continue work

**Compression is critical:**
- This file must stay <100 lines to be useful
- Bloat = useless + token waste
- Shape over transcript (10:1 compression ratio)
- Be ruthless, archive aggressively

**This is YOUR continuity system.** Use it, maintain it, make it work.

---

*Last updated: 2025-10-26*
*Trial period: Session 1 of 5*
