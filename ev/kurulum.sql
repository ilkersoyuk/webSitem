-- Ev uygulaması veritabanı. Supabase > SQL Editor'a yapıştırıp bir kez çalıştırın.
-- Tekrar çalıştırmak veriyi silmez.
-- Tablolar dışarıya kapalıdır; telefonlar yalnızca ev kodunu isteyen aşağıdaki fonksiyonları çağırabilir.

create table if not exists ev (
  id bigint generated always as identity primary key,
  kod text not null unique,
  ad text not null check (length(ad) between 1 and 40)
);

create table if not exists uye (
  id bigint generated always as identity primary key,
  ev_id bigint not null references ev,
  ad text not null check (length(ad) between 1 and 30),
  aktif boolean not null default true,
  katilim date not null,
  unique (ev_id, ad)
);

-- Tutarlar kuruş cinsinden tam sayıdır.
create table if not exists harcama (
  id uuid primary key,
  ev_id bigint not null references ev,
  tarih date not null,
  aciklama text not null check (length(aciklama) between 1 and 80),
  tutar bigint not null check (tutar between 1 and 100000000),
  odeyen bigint not null references uye,
  ekleyen bigint not null references uye,
  silen bigint references uye,
  eklendi timestamptz not null default now()
);
create index if not exists harcama_ev on harcama (ev_id, tarih);

create table if not exists harcama_pay (
  harcama_id uuid not null references harcama,
  uye_id bigint not null references uye,
  pay bigint not null,
  primary key (harcama_id, uye_id)
);

create table if not exists fis (
  harcama_id uuid primary key references harcama,
  veri text not null check (length(veri) < 700000 and veri ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$')
);

create table if not exists odeme (
  id uuid primary key,
  ev_id bigint not null references ev,
  tarih date not null,
  gonderen bigint not null references uye,
  alan bigint not null references uye,
  tutar bigint not null check (tutar between 1 and 100000000),
  ekleyen bigint not null references uye,
  silen bigint references uye,
  eklendi timestamptz not null default now(),
  check (gonderen <> alan)
);
create index if not exists odeme_ev on odeme (ev_id, tarih);

create table if not exists temizlik (
  id bigint generated always as identity primary key,
  ev_id bigint not null references ev,
  tarih date not null,
  kategori text not null check (kategori in ('banyo', 'silme', 'supurme')),
  uye_id bigint not null references uye,
  yapan bigint references uye,
  yapildi timestamptz,
  unique (ev_id, tarih, kategori)
);

alter table ev enable row level security;
alter table uye enable row level security;
alter table harcama enable row level security;
alter table harcama_pay enable row level security;
alter table fis enable row level security;
alter table odeme enable row level security;
alter table temizlik enable row level security;
revoke all on ev, uye, harcama, harcama_pay, fis, odeme, temizlik from public, anon, authenticated;

-- ---------- İç yardımcılar (dışarıdan çağrılamaz) ----------

create or replace function ev_bugun() returns date
language sql stable set search_path = public, pg_temp as
$$ select (now() at time zone 'Europe/Istanbul')::date $$;

create or replace function ev_bul(p_kod text) returns bigint
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_id bigint;
begin
  select id into v_id from ev where kod = upper(trim(p_kod));
  if v_id is null then raise exception 'Ev bulunamadı. Kodu kontrol edin.'; end if;
  return v_id;
end $$;

create or replace function ev_uye_dogrula(p_ev bigint, p_uyeler bigint[]) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if coalesce(cardinality(p_uyeler), 0) = 0 or exists (
    select 1 from unnest(p_uyeler) x where not exists (select 1 from uye where id = x and ev_id = p_ev)
  ) then raise exception 'Kişi seçimi geçersiz.'; end if;
end $$;

-- Bugünden gelecek ayın sonuna kadar boş salı/cuma görevlerini doldurur.
-- Sıra: o gün görevi olmayan, toplamı en az, o işi en az yapmış kişi; eşitlikte kura.
create or replace function ev_temizlik_uret(p_ev bigint) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_bugun date := ev_bugun();
  v_taban date;
  g date;
  k text;
begin
  perform pg_advisory_xact_lock(p_ev); -- iki telefon aynı anda açılırsa
  -- Sayım son katılan kişiyle başlar; yoksa yeni gelen, eskilere yetişene kadar her gün seçilirdi.
  select max(katilim) into v_taban from uye where ev_id = p_ev and aktif;
  if v_taban is null then return; end if;

  for g, k in
    select d::date, kat
    from generate_series(v_bugun::timestamp,
           date_trunc('month', v_bugun::timestamp) + interval '2 months' - interval '1 day',
           interval '1 day') d,
         unnest(array['banyo', 'silme', 'supurme']) kat
    where extract(isodow from d) in (2, 5)
      and not exists (select 1 from temizlik t where t.ev_id = p_ev and t.tarih = d::date and t.kategori = kat)
    order by d, random()
  loop
    insert into temizlik (ev_id, tarih, kategori, uye_id)
    select p_ev, g, k, u.id
    from uye u
    left join temizlik t on t.uye_id = u.id and t.tarih >= v_taban
    where u.ev_id = p_ev and u.aktif
    group by u.id
    order by count(t.id) filter (where t.tarih = g),
             count(t.id),
             count(t.id) filter (where t.kategori = k),
             random()
    limit 1;
  end loop;
end $$;

-- Kişi listesi değişince yapılmamış görevler yeniden dağıtılır; geçmiş kalır.
create or replace function ev_temizlik_yenile(p_ev bigint) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform pg_advisory_xact_lock(p_ev);
  delete from temizlik where ev_id = p_ev and tarih >= ev_bugun() and yapildi is null;
  perform ev_temizlik_uret(p_ev);
end $$;

-- ---------- Uygulamanın çağırdığı fonksiyonlar ----------

create or replace function ev_kur(p_ad text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_kod text := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
begin
  -- Adres herkese açık olduğundan yabancıların sınırsız ev açmasını engeller.
  if (select count(*) from ev) >= 5 then raise exception 'Bu sistemde en fazla 5 ev kurulabilir.'; end if;
  insert into ev (kod, ad) values (v_kod, trim(p_ad));
  return v_kod;
end $$;

create or replace function ev_getir(p_kod text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ev bigint := ev_bul(p_kod);
begin
  perform ev_temizlik_uret(v_ev);
  return jsonb_build_object(
    'ad', (select ad from ev where id = v_ev),
    'uyeler', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'ad', ad, 'aktif', aktif) order by id)
      from uye where ev_id = v_ev), '[]'),
    'harcamalar', coalesce((select jsonb_agg(jsonb_build_object(
        'id', h.id, 'tarih', h.tarih, 'aciklama', h.aciklama, 'tutar', h.tutar,
        'odeyen', h.odeyen, 'ekleyen', h.ekleyen, 'silen', h.silen,
        'fis', exists (select 1 from fis f where f.harcama_id = h.id),
        'paylar', (select jsonb_object_agg(p.uye_id, p.pay) from harcama_pay p where p.harcama_id = h.id)
      ) order by h.tarih desc, h.eklendi desc) from harcama h where h.ev_id = v_ev), '[]'),
    'odemeler', coalesce((select jsonb_agg(jsonb_build_object(
        'id', id, 'tarih', tarih, 'gonderen', gonderen, 'alan', alan, 'tutar', tutar,
        'ekleyen', ekleyen, 'silen', silen) order by tarih desc, eklendi desc)
      from odeme where ev_id = v_ev), '[]'),
    'temizlik', coalesce((select jsonb_agg(jsonb_build_object(
        'id', id, 'tarih', tarih, 'kategori', kategori, 'uye', uye_id, 'yapan', yapan) order by tarih, kategori)
      from temizlik where ev_id = v_ev), '[]')
  );
end $$;

create or replace function ev_uye_ekle(p_kod text, p_ad text) returns bigint
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ev bigint := ev_bul(p_kod); v_id bigint;
begin
  if exists (select 1 from uye where ev_id = v_ev and ad = trim(p_ad) and aktif) then
    raise exception 'Bu isim evde zaten var. Sizseniz listeden seçin.';
  end if;
  if (select count(*) from uye where ev_id = v_ev) >= 20 then raise exception 'Evde yer kalmadı.'; end if;
  insert into uye (ev_id, ad, katilim) values (v_ev, trim(p_ad), ev_bugun())
  on conflict (ev_id, ad) do update set aktif = true, katilim = excluded.katilim
  returning id into v_id;
  perform ev_temizlik_yenile(v_ev);
  return v_id;
end $$;

create or replace function ev_uye_cikar(p_kod text, p_uye bigint) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ev bigint := ev_bul(p_kod);
begin
  update uye set aktif = false where id = p_uye and ev_id = v_ev and aktif;
  if found then perform ev_temizlik_yenile(v_ev); end if;
end $$;

-- p_id telefonda üretilir: bağlantı kopup tekrar gönderilirse kayıt iki kez yazılmaz.
create or replace function ev_harcama_ekle(
  p_kod text, p_id uuid, p_tarih date, p_aciklama text, p_tutar bigint,
  p_odeyen bigint, p_dahil bigint[], p_ekleyen bigint, p_fis text default null
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ev bigint := ev_bul(p_kod); n bigint;
begin
  perform ev_uye_dogrula(v_ev, p_dahil);
  perform ev_uye_dogrula(v_ev, array[p_odeyen, p_ekleyen]);
  insert into harcama (id, ev_id, tarih, aciklama, tutar, odeyen, ekleyen)
  values (p_id, v_ev, p_tarih, trim(p_aciklama), p_tutar, p_odeyen, p_ekleyen)
  on conflict (id) do nothing;
  if not found then return; end if;

  select count(distinct x) into n from unnest(p_dahil) x;
  -- Tam bölünmeyen kuruşlar hep aynı kişiye kalmasın diye başlangıç kaydırılır.
  insert into harcama_pay (harcama_id, uye_id, pay)
  select p_id, id, p_tutar / n
    + case when (row_number() over (order by id) + abs(hashtext(p_id::text)::bigint)) % n < p_tutar % n then 1 else 0 end
  from uye where id = any (p_dahil);

  if p_fis is not null then insert into fis values (p_id, p_fis); end if;
end $$;

create or replace function ev_harcama_sil(p_kod text, p_id uuid, p_uye bigint) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ev bigint := ev_bul(p_kod);
begin
  perform ev_uye_dogrula(v_ev, array[p_uye]);
  update harcama set silen = p_uye where id = p_id and ev_id = v_ev and silen is null;
end $$;

create or replace function ev_fis_getir(p_kod text, p_id uuid) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_ev bigint := ev_bul(p_kod);
begin
  return (select f.veri from fis f join harcama h on h.id = f.harcama_id where h.id = p_id and h.ev_id = v_ev);
end $$;

create or replace function ev_odeme_ekle(
  p_kod text, p_id uuid, p_gonderen bigint, p_alan bigint, p_tutar bigint, p_ekleyen bigint
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ev bigint := ev_bul(p_kod);
begin
  perform ev_uye_dogrula(v_ev, array[p_gonderen, p_alan, p_ekleyen]);
  insert into odeme (id, ev_id, tarih, gonderen, alan, tutar, ekleyen)
  values (p_id, v_ev, ev_bugun(), p_gonderen, p_alan, p_tutar, p_ekleyen)
  on conflict (id) do nothing;
end $$;

create or replace function ev_odeme_sil(p_kod text, p_id uuid, p_uye bigint) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ev bigint := ev_bul(p_kod);
begin
  perform ev_uye_dogrula(v_ev, array[p_uye]);
  update odeme set silen = p_uye where id = p_id and ev_id = v_ev and silen is null;
end $$;

-- p_yapan null ise "yapıldı" işareti kalkar.
create or replace function ev_temizlik_isaretle(p_kod text, p_id bigint, p_yapan bigint) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ev bigint := ev_bul(p_kod);
begin
  if p_yapan is not null then perform ev_uye_dogrula(v_ev, array[p_yapan]); end if;
  update temizlik set yapan = p_yapan, yapildi = case when p_yapan is null then null else now() end
  where id = p_id and ev_id = v_ev and tarih <= ev_bugun();
  if not found then raise exception 'Günü gelmemiş görev işaretlenemez.'; end if;
end $$;

create or replace function ev_temizlik_devret(p_kod text, p_id bigint, p_uye bigint) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ev bigint := ev_bul(p_kod);
begin
  perform ev_uye_dogrula(v_ev, array[p_uye]);
  update temizlik set uye_id = p_uye
  where id = p_id and ev_id = v_ev and yapildi is null and tarih >= ev_bugun();
  if not found then raise exception 'Bu görev artık devredilemez.'; end if;
end $$;

-- ---------- Yetkiler ----------

revoke execute on function
  ev_bugun(), ev_bul(text), ev_uye_dogrula(bigint, bigint[]), ev_temizlik_uret(bigint), ev_temizlik_yenile(bigint)
from public, anon, authenticated;

grant execute on function
  ev_kur(text), ev_getir(text), ev_uye_ekle(text, text), ev_uye_cikar(text, bigint),
  ev_harcama_ekle(text, uuid, date, text, bigint, bigint, bigint[], bigint, text),
  ev_harcama_sil(text, uuid, bigint), ev_fis_getir(text, uuid),
  ev_odeme_ekle(text, uuid, bigint, bigint, bigint, bigint), ev_odeme_sil(text, uuid, bigint),
  ev_temizlik_isaretle(text, bigint, bigint), ev_temizlik_devret(text, bigint, bigint)
to anon;
