-- Enable Supabase Realtime for inventory_items
-- Requires: RLS + SELECT policy so subscriptions are scoped per household.

-- 1. REPLICA IDENTITY FULL so DELETE/UPDATE payloads include full old row
--    (needed to read household_id and id on deletes).
ALTER TABLE public.inventory_items REPLICA IDENTITY FULL;

-- 2. Enable Row Level Security.
ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;

-- 3. SELECT policy: household members can read their household's items.
CREATE POLICY "household_members_can_select_inventory"
  ON public.inventory_items
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.household_memberships hm
      WHERE hm.household_id = inventory_items.household_id
        AND hm.user_id = auth.uid()
    )
  );

-- 4. Add table to the supabase_realtime publication.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime'
  ) THEN
    CREATE PUBLICATION supabase_realtime;
  END IF;
END
$$;

ALTER PUBLICATION supabase_realtime ADD TABLE public.inventory_items;
