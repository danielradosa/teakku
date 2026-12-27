-- Theme names, step 1 of 2. Run BEFORE the client with the new names is deployed.
--
-- Lets settings.theme hold the new names next to the old ones, so the deployed
-- client and the new one can both save. Changes no row. Also gives the column a
-- default its own check accepts (it was 'teanote-default', which it refuses).

begin;

alter table public.settings drop constraint settings_theme_check;
alter table public.settings add constraint settings_theme_check check (theme in (
  'Teakku Sencha', 'Teakku Hojicha', 'Teakku Gyokuro', 'Teakku Sakura',
  'Teanote Default', 'Teanote Cozy', 'Teanote Night', 'Teanote Sakura'
));
alter table public.settings alter column theme set default 'Teakku Sencha';

commit;
