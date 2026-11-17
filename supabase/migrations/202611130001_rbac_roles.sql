-- Separate migration: PostgreSQL must commit enum additions before using them.
alter type public.user_role add value if not exists 'MANAGER';
