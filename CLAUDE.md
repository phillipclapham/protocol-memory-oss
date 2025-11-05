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

**Session 2025-11-05 (Session 22K.1 - Relationship Tab UI Implementation):**
```
→ [!read-memory] + ultrathink mode → execute Session 22K.1 per execution plan
→ Problem: Backend complete (22J.1) but frontend incomplete (2 fields vs 5 sections)
→ Built: HTML (5 sections), CSS (220→150 lines), JS (5 methods, 195 lines)
→ Integration: app.js + profile-manager.js lifecycle hooks
→ USER FEEDBACK: "Feels like different design language" → CSS rewrite for consistency
→ Fixed: Matched .form-group pattern, .field-label styling, energy button style
→ RESULT: ✅ Complete relationship tab, visually consistent, ready for 22K.2
→ Commits: 0df9380 (implementation), 0d6cbdb (memory), 317ebf4 (polish)
```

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

---

### Active Threads (Max 15 items total)

#### Questions (max 5)
- (none currently - clear for Session 22K.2)

#### Thoughts (max 5)
- thought: (Nov 5) User catches design inconsistencies immediately - strong UX attention
- thought: (Nov 5) Context window concerns valid but data-driven decisions work better

#### Blocked (max 3)
- (none - all blockers cleared)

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
- Catches design inconsistencies immediately (Session 22K.1: "feels like different design language")
- Good instincts on context management (suggests clearing conversations proactively)

**Work patterns:**
- Systematic, one-task-at-a-time approach (follows protocol discipline)
- Document state before moving conversations
- CRITICAL: Must test incrementally, not delete everything at once
- Prefers live testing over local testing (deploy first, validate on real site)

---

### Learned Principles (Max 10 lines)

**Technical:**
- Global auto-save systems catch ALL inputs (including modal fields) - need exclusion checks
- Modal inputs trigger global event listeners unless explicitly excluded
- Design consistency requires matching: .form-group pattern, .field-label styling, button patterns
- When building new UI, read existing patterns first (avoid creating new design language)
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

*Last updated: 2025-11-05*
*Sessions tracked: 9+ (well past trial period, system proven valuable)*
