-- Miss Radwa platform schema
create table if not exists public.admins (user_id uuid primary key references auth.users(id) on delete cascade, role text not null default 'owner');
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from public.admins where user_id = auth.uid()) $$;

create table if not exists public.site_settings (
  id int primary key default 1 check (id = 1),
  teacher_name text default 'ميس رضوى',
  teacher_title text default 'معلمة اللغة العربية والتأسيس',
  hero_title text default 'أهلًا بكم في عالم اللغة العربية',
  hero_text text default 'دروس مبسطة وممتعة لتأسيس أطفالكم في اللغة العربية خطوة بخطوة، مجانًا لكل الطلاب.',
  intro text default 'أؤمن أن كل طفل يستطيع أن يحب العربية إذا تعلمها بالصبر والبساطة والتكرار الممتع. دروسي تبدأ من الحروف وتصل بالطالب إلى القراءة والكتابة والإملاء بثقة.',
  about text default 'أنا ميس رضوى، معلمة لغة عربية وتأسيس. أعتمد في شرحي على التدرج، والأمثلة القريبة من الطفل، والتدريب المستمر حتى يتقن الطالب المهارة قبل الانتقال لما بعدها.',
  phone text default '',
  whatsapp text default '',
  email text default '',
  photo_url text default '',
  footer_text text default 'جميع الدروس مجانية لكل الطلاب'
);
insert into public.site_settings (id) values (1) on conflict do nothing;

create table if not exists public.sections (
  id bigint generated always as identity primary key,
  stage text not null check (stage in ('foundation','primary','prep')),
  name text not null,
  description text default '',
  sort_order int not null default 0,
  visible boolean not null default true
);
create table if not exists public.playlists (
  id bigint generated always as identity primary key,
  section_id bigint not null references public.sections(id) on delete cascade,
  title text not null,
  sort_order int not null default 0
);
create table if not exists public.lessons (
  id bigint generated always as identity primary key,
  title text not null,
  description text default '',
  youtube_id text not null check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  youtube_url text default '',
  section_id bigint not null references public.sections(id) on delete cascade,
  playlist_id bigint references public.playlists(id) on delete set null,
  sort_order int not null default 0,
  published boolean not null default true,
  featured boolean not null default false,
  thumbnail_url text default '',
  created_at timestamptz not null default now()
);
create index if not exists lessons_section_idx on public.lessons(section_id, sort_order);
create table if not exists public.page_views (day date not null, path text not null, views int not null default 0, primary key (day, path));

create or replace function public.track_view(p_path text) returns void language plpgsql security definer set search_path = public as $$
begin
  if length(p_path) > 120 then return; end if;
  insert into public.page_views(day, path, views) values (current_date, p_path, 1)
  on conflict (day, path) do update set views = public.page_views.views + 1;
end $$;
revoke all on function public.track_view(text) from public;
grant execute on function public.track_view(text) to anon, authenticated;

alter table public.admins enable row level security;
alter table public.site_settings enable row level security;
alter table public.sections enable row level security;
alter table public.playlists enable row level security;
alter table public.lessons enable row level security;
alter table public.page_views enable row level security;

create policy "admins read own" on public.admins for select using (user_id = auth.uid());
create policy "settings public read" on public.site_settings for select using (true);
create policy "settings admin write" on public.site_settings for update using (public.is_admin()) with check (public.is_admin());
create policy "sections public read" on public.sections for select using (visible or public.is_admin());
create policy "sections admin write" on public.sections for all using (public.is_admin()) with check (public.is_admin());
create policy "playlists public read" on public.playlists for select using (true);
create policy "playlists admin write" on public.playlists for all using (public.is_admin()) with check (public.is_admin());
create policy "lessons public read" on public.lessons for select using (published or public.is_admin());
create policy "lessons admin write" on public.lessons for all using (public.is_admin()) with check (public.is_admin());
create policy "views admin read" on public.page_views for select using (public.is_admin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site', 'site', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
create policy "site files public read" on storage.objects for select using (bucket_id = 'site');
create policy "site files admin insert" on storage.objects for insert with check (bucket_id = 'site' and public.is_admin());
create policy "site files admin update" on storage.objects for update using (bucket_id = 'site' and public.is_admin());
create policy "site files admin delete" on storage.objects for delete using (bucket_id = 'site' and public.is_admin());

insert into public.sections (stage, name, sort_order)
select 'foundation', n, i from unnest(array['تعليم الحروف العربية','الحروف بالحركات الثلاث','الحروف في أول ووسط وآخر الكلمة','المدود','التهجئة','القراءة','الكتابة','الإملاء','نور البيان','تدريبات تأسيسية']) with ordinality as t(n,i);
insert into public.sections (stage, name, sort_order)
select 'primary', n, i from unnest(array['الصف الأول الابتدائي','الصف الثاني الابتدائي','الصف الثالث الابتدائي','الصف الرابع الابتدائي','الصف الخامس الابتدائي','الصف السادس الابتدائي']) with ordinality as t(n,i);
insert into public.sections (stage, name, sort_order)
select 'prep', n, i from unnest(array['الصف الأول الإعدادي','الصف الثاني الإعدادي','الصف الثالث الإعدادي']) with ordinality as t(n,i);

grant usage on schema public to anon, authenticated;
grant select on public.site_settings, public.sections, public.playlists, public.lessons to anon, authenticated;
grant insert, update, delete on public.site_settings, public.sections, public.playlists, public.lessons to authenticated;
grant select on public.admins, public.page_views to authenticated;
grant usage, select on all sequences in schema public to authenticated;
