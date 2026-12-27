-- Theme names, step 2 of 2. Run some days AFTER the client with the new names is
-- deployed: a tab still open on the old client can't save its theme after this.
--
-- Moves every row to the new names and stops accepting the old ones. Then
-- OLD_NAMES in client/src/helpers/themes.ts is needed only for the name a
-- device has cached in localStorage.

begin;

update public.settings
set theme = case theme
  when 'Teanote Default' then 'Teakku Sencha'
  when 'Teanote Cozy' then 'Teakku Hojicha'
  when 'Teanote Night' then 'Teakku Gyokuro'
  when 'Teanote Sakura' then 'Teakku Sakura'
end
where theme like 'Teanote %';

alter table public.settings drop constraint settings_theme_check;
alter table public.settings add constraint settings_theme_check check (theme in (
  'Teakku Sencha', 'Teakku Hojicha', 'Teakku Gyokuro', 'Teakku Sakura'
));

commit;
