alter table public.ideas alter column status drop default;

alter type public.idea_status rename to idea_status_legacy;

create type public.idea_status as enum (
  'Brainstorm (LI1)',
  'Registrada (LI2)',
  'Com Saving Estimado (LI3)',
  'Aprovadas (LI4)',
  'Implementadas (LI5)'
);

alter table public.ideas
  alter column status type public.idea_status
  using (
    case status::text
      when 'Draft' then 'Brainstorm (LI1)'
      when 'Submitted' then 'Registrada (LI2)'
      when 'Under Analysis' then 'Com Saving Estimado (LI3)'
      when 'Validation' then 'Com Saving Estimado (LI3)'
      when 'LI4 Approved' then 'Aprovadas (LI4)'
      when 'LI5 Implemented' then 'Implementadas (LI5)'
      when 'LI6 Rejected' then 'Brainstorm (LI1)'
      else 'Brainstorm (LI1)'
    end
  )::public.idea_status;

alter table public.idea_status_history
  alter column from_status type public.idea_status
  using (
    case from_status::text
      when 'Draft' then 'Brainstorm (LI1)'
      when 'Submitted' then 'Registrada (LI2)'
      when 'Under Analysis' then 'Com Saving Estimado (LI3)'
      when 'Validation' then 'Com Saving Estimado (LI3)'
      when 'LI4 Approved' then 'Aprovadas (LI4)'
      when 'LI5 Implemented' then 'Implementadas (LI5)'
      when 'LI6 Rejected' then 'Brainstorm (LI1)'
      else null
    end
  )::public.idea_status,
  alter column to_status type public.idea_status
  using (
    case to_status::text
      when 'Draft' then 'Brainstorm (LI1)'
      when 'Submitted' then 'Registrada (LI2)'
      when 'Under Analysis' then 'Com Saving Estimado (LI3)'
      when 'Validation' then 'Com Saving Estimado (LI3)'
      when 'LI4 Approved' then 'Aprovadas (LI4)'
      when 'LI5 Implemented' then 'Implementadas (LI5)'
      when 'LI6 Rejected' then 'Brainstorm (LI1)'
      else 'Brainstorm (LI1)'
    end
  )::public.idea_status;

do $$
declare
  function_definition text;
begin
  select pg_get_functiondef('public.apply_program_import(jsonb,text,text,integer)'::regprocedure)
    into function_definition;
  function_definition := replace(
    function_definition,
    '''Draft''',
    '''Brainstorm (LI1)'''
  );
  execute function_definition;
end;
$$;

drop type public.idea_status_legacy;

alter table public.ideas
  alter column status set default 'Brainstorm (LI1)'::public.idea_status;
