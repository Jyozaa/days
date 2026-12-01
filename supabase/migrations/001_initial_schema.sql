-- Days schema v1
-- Persists only the source data required to reconstruct the visualisation.
-- Tens of thousands of generated calendar dates are NOT stored.

create table if not exists public.people (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade not null,
  display_name text not null check (length(display_name) between 1 and 100),
  relationship text not null default 'Self' check (length(relationship) between 1 and 100),
  birth_date date not null,
  lifespan_years integer not null default 90 check (lifespan_years between 1 and 150),
  accent_colour text not null default '#AF674B',
  sort_order integer not null default 0,
  is_visible boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade not null,
  title text not null check (length(title) between 1 and 200),
  description text check (length(description) <= 2000),
  start_date date not null,
  end_date date,
  category text not null default 'Other' check (length(category) between 1 and 100),
  colour text,
  visibility text not null default 'private' check (visibility in ('public', 'private')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.event_people (
  event_id uuid references public.events(id) on delete cascade not null,
  person_id uuid references public.people(id) on delete cascade not null,
  primary key (event_id, person_id)
);

create table if not exists public.settings (
  owner_id uuid references auth.users(id) on delete cascade primary key,
  default_person_id uuid references public.people(id) on delete set null,
  default_lifespan_years integer not null default 90 check (default_lifespan_years between 1 and 150),
  timezone text not null default 'Europe/London',
  theme text not null default 'light' check (theme in ('light', 'dark', 'system')),
  background_colour text not null default '#FAF9F6',
  elapsed_circle_colour text not null default '#62645F',
  future_circle_colour text not null default '#DADAD5',
  today_accent text not null default '#AF674B',
  event_accent_colours text[] not null default array['#8A8C7B', '#AF674B', '#5B6770'],
  circle_size integer not null default 4 check (circle_size between 1 and 20),
  circle_spacing integer not null default 2 check (circle_spacing between 0 and 20),
  default_view text not null default 'individual' check (default_view in ('individual', 'family')),
  public_visibility boolean not null default false,
  updated_at timestamptz not null default now()
);

create index if not exists people_owner_idx on public.people(owner_id);
create index if not exists people_visible_idx on public.people(owner_id, is_visible);
create index if not exists events_owner_idx on public.events(owner_id);
create index if not exists events_start_date_idx on public.events(start_date);
create index if not exists event_people_event_idx on public.event_people(event_id);
create index if not exists event_people_person_idx on public.event_people(person_id);

-- Row Level Security: owners can only access their own records.
alter table public.people enable row level security;
alter table public.events enable row level security;
alter table public.event_people enable row level security;
alter table public.settings enable row level security;

create policy "people own access" on public.people
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

create policy "events own access" on public.events
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

create policy "event_people via events" on public.event_people
  for all using (
    exists (select 1 from public.events e where e.id = event_id and e.owner_id = auth.uid())
  )
  with check (
    exists (select 1 from public.events e where e.id = event_id and e.owner_id = auth.uid())
  );

create policy "settings own access" on public.settings
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

-- Public visibility: allow read of public people/events/settings when enabled.
create policy "people public read" on public.people
  for select using (is_visible and (select public_visibility from public.settings s where s.owner_id = people.owner_id));

create policy "events public read" on public.events
  for select using (visibility = 'public');

create policy "settings public read" on public.settings
  for select using (public_visibility);
