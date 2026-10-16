begin;

select plan(10);

select has_table('public','mce_configurations','MCE configuration table exists');
select has_table('public','mce_month_closures','MCE closure table exists');
select has_table('public','mce_events','MCE immutable event table exists');
select has_column('public','saving_forecasts','calculation_basis','Forecast keeps its calculation snapshot');
select has_column('public','saving_actuals','mce_resolution','Actual stores explicit resolution');
select has_function('public','mce_configure',array['jsonb'],'Configure RPC exists');
select has_function('public','mce_save_month',array['jsonb'],'Save/close RPC exists');
select has_function('public','mce_reopen_month',array['date','text','integer'],'Reopen RPC exists');
select col_is_pk('public','mce_month_closures','reference_month','One closure row exists per month');
select policies_are('public','mce_events',array['authenticated read mce events'],'Events expose read-only RLS');

select * from finish();
rollback;
