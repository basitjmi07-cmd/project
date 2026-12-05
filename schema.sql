-- Supabase PostgreSQL schema for Gym Membership Registration
-- Run this script in your Supabase Project -> SQL Editor.

CREATE TABLE IF NOT EXISTS public.members (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    full_name text NOT NULL,
    phone_number text NOT NULL,
    age integer NOT NULL CHECK (age >= 12 AND age <= 120),
    weight_kg numeric(5, 2) CHECK (weight_kg IS NULL OR (weight_kg > 0 AND weight_kg <= 500)),
    fitness_goal text NOT NULL CHECK (
        fitness_goal IN ('Muscle Gain', 'Fat Loss', 'General Fitness')
    ),
    membership_plan text NOT NULL CHECK (
        membership_plan IN ('1 Month', '3 Months', '6 Months')
    ),
    preferred_batch text NOT NULL CHECK (
        preferred_batch IN ('Morning 7:00 AM', 'Evening 6:00 PM')
    ),
    created_at timestamptz NOT NULL DEFAULT now()
);

-- Index for sorting newest members first and filtering by batch
CREATE INDEX IF NOT EXISTS idx_members_created_at
    ON public.members (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_members_preferred_batch
    ON public.members (preferred_batch);

-- Enable Row Level Security (RLS)
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;

-- Public client policies for anon/authenticated requests via supabase-js
-- Note: Restrict these policies if you add user authentication later.
CREATE POLICY "Allow read access to members"
    ON public.members
    FOR SELECT
    TO anon, authenticated
    USING (true);

CREATE POLICY "Allow insert access to members"
    ON public.members
    FOR INSERT
    TO anon, authenticated
    WITH CHECK (true);

CREATE POLICY "Allow update access to members"
    ON public.members
    FOR UPDATE
    TO anon, authenticated
    USING (true)
    WITH CHECK (true);

CREATE POLICY "Allow delete access to members"
    ON public.members
    FOR DELETE
    TO anon, authenticated
    USING (true);
