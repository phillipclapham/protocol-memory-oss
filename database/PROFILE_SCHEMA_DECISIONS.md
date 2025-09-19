# Profile Database Schema - Design Decisions

**Session 10a**: Profile Database Architecture
**Date**: September 18, 2025
**Goal**: Foundation for multiple AI profiles - THE DIFFERENTIATOR

## Core Architecture Decision: Profile-Centric Design

**Decision**: Everything filtered by `profile_id` instead of just `user_id`

**Rationale**:
- Enables complete data isolation between AI relationships
- Supports the core value proposition: work-you vs personal-you
- Foundation for tier-based monetization
- Scales to unlimited profiles per user

## Table Designs

### 1. `profiles` Table

```sql
CREATE TABLE profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  name VARCHAR(50) NOT NULL,
  type VARCHAR(20) DEFAULT 'custom', -- personal, work, creative, custom
  avatar_color VARCHAR(7) DEFAULT '#6366f1',
  avatar_icon VARCHAR(20) DEFAULT 'user',
  is_default BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

**Key Decisions**:

- **Name Limit (50 chars)**: Short enough for UI display, long enough for meaning
- **Type Field**: Enables profile templates (personal, work, creative) + custom
- **Avatar System**: Color + icon for visual differentiation in UI
- **is_default**: Each user needs one default profile (enforced by EXCLUDE constraint)
- **UUID**: Enables profile sharing/collaboration in future phases

### 2. `profile_limits` Table

```sql
CREATE TABLE profile_limits (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  tier VARCHAR(20) DEFAULT 'free',
  max_profiles INTEGER DEFAULT 1,
  features JSONB DEFAULT '{"contexts": false, "ai_memory": false, "collaboration": false}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

**Key Decisions**:

- **Tier-Based Limits**: Foundation for monetization strategy
- **JSONB Features**: Flexible feature gate system
- **Default Free Tier**: New users start with 1 profile
- **User-Level**: Limits apply across all profiles for a user

### 3. `protocol_memory` Table Migration

**Changes**:
- Add `profile_id UUID REFERENCES profiles(id) ON DELETE CASCADE`
- Remove `UNIQUE(user_id)` constraint
- Add `UNIQUE(user_id, profile_id)` constraint
- Update RLS policies to include profile ownership check

**Migration Strategy**:
1. Create default "Personal" profile for each existing user
2. Link existing data to default profile
3. Ensure no data loss during transition

## Constraint Decisions

### 1. Profile Name Uniqueness
```sql
CONSTRAINT profiles_user_name_unique UNIQUE(user_id, name)
```
**Rationale**: Users can't have duplicate profile names (would be confusing in UI)

### 2. One Default Profile Per User
```sql
CONSTRAINT profiles_one_default_per_user EXCLUDE (user_id WITH =) WHERE (is_default = true)
```
**Rationale**: Ensures app always has a profile to load on startup

### 3. Profile-Memory Uniqueness
```sql
CONSTRAINT protocol_memory_user_profile_unique UNIQUE (user_id, profile_id)
```
**Rationale**: One protocol_memory record per profile (maintains 1:1 relationship)

## Security & Performance

### Row Level Security (RLS)
- **Profiles**: Users can only CRUD their own profiles
- **Profile Limits**: Users can only read their own limits
- **Protocol Memory**: Updated to check profile ownership through JOIN

### Indexes
- `idx_profiles_user_id`: Fast profile lookup per user
- `idx_profiles_is_default`: Fast default profile queries
- `idx_protocol_memory_profile_id`: Fast data lookup per profile
- `idx_profile_limits_tier`: Fast tier-based queries

## Helper Functions

### `can_create_profile(user_uuid)`
- Checks current profile count vs tier limits
- Returns boolean for UI gating
- Used before profile creation

### `get_default_profile(user_uuid)`
- Returns default profile UUID for user
- Used during app initialization
- Fallback when no profile specified

## Monetization Foundation

### Tier Structure
- **Free**: 1 profile, basic features
- **Starter**: 1 profile, enhanced features
- **Pro**: 3 profiles, full features
- **Team**: Unlimited profiles, collaboration features

### Feature Gates (JSONB)
```json
{
  "contexts": true,      // Unlimited contexts vs 3 basic
  "ai_memory": true,     // AI learns and remembers vs stateless
  "collaboration": true  // Share profiles/contexts with team
}
```

## Migration Safety

### Zero-Downtime Strategy
1. Add nullable `profile_id` column
2. Create default profiles for existing users
3. Populate `profile_id` for existing records
4. Make `profile_id` NOT NULL
5. Drop old constraints, add new ones

### Data Validation
- All existing users get "Personal" default profile
- All existing `protocol_memory` records linked to default
- No data loss or orphaned records

## Success Criteria

✅ **Complete Data Isolation**: Each profile's data completely separate
✅ **Tier Enforcement**: Profile creation blocked at limits
✅ **Migration Safety**: Zero data loss during upgrade
✅ **Performance**: Indexed for fast profile switching
✅ **Security**: RLS prevents cross-user data access
✅ **Monetization Ready**: Tier system enables revenue

## Next Phase Integration

This schema enables:
- **Session 10b**: Profile switching implementation
- **Session 10c**: Profile management UI
- **Session 10d**: Profile templates and onboarding
- **Phase 4**: Stripe integration with tier enforcement
- **Phase 5**: Contexts system per profile
- **Phase 6**: AI memory per profile relationship

## The Differentiator

**ChatGPT**: One AI for everything
**Protocol Memory**: Multiple specialized AI relationships

This database architecture makes that differentiation possible at scale.