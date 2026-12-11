-- The shopping page a garment was imported from (링크로 등록).
--
-- Stored so the detail screen can open the product again, and so a later
-- duplicate check has something to compare. It is the canonical URL the app
-- computed (`locateProduct`), not whatever the user pasted, so the same product
-- shared through different tracking links lands on one value.
--
-- Written once, at creation. The edit form does not own it and never sends it.

alter table public.items
  add column if not exists source_url text;

alter table public.items
  drop constraint if exists items_source_url_length,
  drop constraint if exists items_source_url_https;

alter table public.items
  -- Real product URLs are a few hundred characters at most; the ceiling only
  -- stops the column from becoming free storage.
  add constraint items_source_url_length
    check (source_url is null or length(source_url) <= 2048),
  -- The app opens this in a browser. Anything but https — javascript:, a custom
  -- scheme, plain http — is not something it should be handed back.
  add constraint items_source_url_https
    check (source_url is null or source_url like 'https://%');

comment on column public.items.source_url is
  'Canonical https URL of the shopping page the item was imported from. Set at creation only.';
