-- ============================================================================
-- Injanda Trading & Consult — FULL DATABASE SETUP (Supabase / PostgreSQL)
-- Generated from the project source (app.js, data.js).
--
-- HOW TO USE
--   Supabase dashboard -> SQL Editor -> New query -> paste this whole file -> Run.
--   Safe to run again: tables use IF NOT EXISTS and seed rows use ON CONFLICT DO NOTHING,
--   so anything you edited in the Admin panel is never overwritten.
--
-- DATA MODEL
--   The app stores every record as  id (text) + data (jsonb).  Four tables:
--     users     one row per account.   data = {id,user,name,email,pass(sha256),role,phone,addr,at}
--     products  one row per product.   data = {id,cat,kind,name,img,desc,spec,sku,price,old,stock,unit,hidden,log,v:2}
--     orders    one row per order/quote. id = order ref (INJ-xxxxxx / QT-xxxxxx).
--               data = {ref,uid,type,date,customer,items,sub,disc,ship,total,code,status}
--     settings  key/value rows:  'store' (shop settings), 'banners' ({list}), 'vouchers' ({list}), 'meta' ({seeded,at})
--   Storage bucket 'product-images' holds photos uploaded from the Admin panel.
-- ============================================================================

-- 0) REPAIR: if a table with the same name already exists but has the wrong shape
--    (no "data" column, e.g. left over from an older setup), drop it so it is rebuilt below.
--    Tables that already have the correct shape are left untouched.
do $$
declare t text;
begin
  foreach t in array array['users','products','orders','settings'] loop
    if to_regclass('public.' || t) is not null
       and not exists (select 1 from information_schema.columns
                       where table_schema='public' and table_name=t and column_name='data') then
      raise notice 'Rebuilding public.% (wrong structure)', t;
      execute format('drop table public.%I cascade', t);
    end if;
  end loop;
end $$;

-- 1) TABLES ------------------------------------------------------------------
create table if not exists public.users    (id text primary key, data jsonb not null, updated_at timestamptz not null default now());
create table if not exists public.products (id text primary key, data jsonb not null, updated_at timestamptz not null default now());
create table if not exists public.orders   (id text primary key, data jsonb not null, updated_at timestamptz not null default now());
create table if not exists public.settings (id text primary key, data jsonb not null, updated_at timestamptz not null default now());

-- 2) INDEXES (the app filters on these JSON fields) --------------------------
create index if not exists users_login_idx    on public.users    ((data->>'user'));
create index if not exists users_email_idx    on public.users    ((data->>'email'));
create index if not exists orders_uid_idx     on public.orders   ((data->>'uid'));
create index if not exists orders_status_idx  on public.orders   ((data->>'status'));
create index if not exists products_cat_idx   on public.products ((data->>'cat'));

-- 3) REALTIME (full row on UPDATE/DELETE so every device syncs) --------------
alter table public.users    replica identity full;
alter table public.products replica identity full;
alter table public.orders   replica identity full;
alter table public.settings replica identity full;

do $$
declare t text;
begin
  foreach t in array array['users','products','orders','settings'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- 4) PERMISSIONS + ROW LEVEL SECURITY ---------------------------------------
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.users, public.products, public.orders, public.settings to anon, authenticated;

alter table public.users    enable row level security;
alter table public.products enable row level security;
alter table public.orders   enable row level security;
alter table public.settings enable row level security;

-- NOTE: open policies, because the app does its own login (not Supabase Auth).
-- Anyone holding the anon key can read/write. Fine for testing; see the notes before going live.
drop policy if exists "open_all" on public.users;    create policy "open_all" on public.users    for all using (true) with check (true);
drop policy if exists "open_all" on public.products; create policy "open_all" on public.products for all using (true) with check (true);
drop policy if exists "open_all" on public.orders;   create policy "open_all" on public.orders   for all using (true) with check (true);
drop policy if exists "open_all" on public.settings; create policy "open_all" on public.settings for all using (true) with check (true);

-- 5) STORAGE BUCKET for product / banner photos -----------------------------
insert into storage.buckets (id, name, public) values ('product-images', 'product-images', true)
  on conflict (id) do update set public = true;
drop policy if exists "pi_read"   on storage.objects; create policy "pi_read"   on storage.objects for select using (bucket_id = 'product-images');
drop policy if exists "pi_write"  on storage.objects; create policy "pi_write"  on storage.objects for insert with check (bucket_id = 'product-images');
drop policy if exists "pi_update" on storage.objects; create policy "pi_update" on storage.objects for update using (bucket_id = 'product-images');
drop policy if exists "pi_delete" on storage.objects; create policy "pi_delete" on storage.objects for delete using (bucket_id = 'product-images');

-- 6) SEED DATA ---------------------------------------------------------------
-- 6a) Administrator account  (login: 123 / password: 123  -> CHANGE IT in Admin > Settings)
--     pass = SHA-256('injanda::' || password), exactly as app.js computes it.
insert into public.users (id, data) values
 ('u-inj-admin', $j${"id":"u-inj-admin","user":"123","name":"Administrator","email":"admin@localhost","pass":"6185f22841a1b02b90de445492221148742fe15d00882cdd07d3ad7488aa8230","role":"admin","phone":"","addr":"","at":1796195952900}$j$::jsonb)
on conflict (id) do nothing;

-- 6b) Store settings, banners, vouchers, meta
insert into public.settings (id, data) values
 ('store',    $j${"storeName":"Injanda Trading","tagline":"Spare parts & services for the printing and packaging industry","announce":"Free estimate on repairs · 6-month warranty · Made to your drawing or sample","freeShip":5000,"shipFee":150,"lowStock":10,"logoSub":"Trading & Consult","phone":"","email":"","address":""}$j$::jsonb),
 ('banners',  $j${"list":[{"id":"b1","slot":"main","tag":"DIN ISO 9001 CERTIFIED","title":"Precision spare parts for printing & packaging machines","sub":"Made together with manufacturers in Germany — to your drawing or sample.","img":"hero","bg":"#0f1b2d","cat":"all"},{"id":"b2","slot":"main","tag":"WEB UP KITES","title":"Guaranteed 120 kg tensile load","sub":"With or without Bowden cable, heat-resistant or with magnet.","img":"k4","bg":"#16283f","cat":"kites"},{"id":"b3","slot":"main","tag":"ELECTRICAL REPAIR","title":"Servo, drive & PLC repair","sub":"Free estimate · 6 months warranty · free disposal if uneconomical.","img":"e3","bg":"#1d2b33","cat":"electrical"},{"id":"s1","slot":"side","tag":"MANUFACTURING","title":"5-axis CNC machining","sub":"From single parts to series","img":"c1","bg":"#1f3a4d","cat":"manufacturing"},{"id":"s2","slot":"side","tag":"CUTTING","title":"Folding, cutting & circular blades","sub":"Incl. regrinding service","img":"bl2","bg":"#33424a","cat":"blades"},{"id":"s3","slot":"side","tag":"WAREHOUSE","title":"Thousands of parts in stock","sub":"Automated high-rack storage","img":"set","bg":"#3a2c24","cat":"all"}]}$j$::jsonb),
 ('vouchers', $j${"list":[]}$j$::jsonb),
 ('meta',     $j${"seeded":true,"at":1796195952900}$j$::jsonb)
on conflict (id) do nothing;

-- 6c) Product catalogue (31 items, from the 2024 company catalogue)
--     price 0 = "Request a quote";  stock null = not tracked.
insert into public.products (id, data) values
 ('c01', $j${"id":"c01","cat":"kites","kind":"part","name":"Heat-Resistant Web Up Kite","img":"k1","desc":"Heat-resistant web up kites for printing and packaging machines such as MAN, Goss, Wifag, KBA and W&H. Designed to your individual specification for transporting paper, carton and plastic foil.","spec":{"Guaranteed tensile load":"120 kg","Fits":"MAN, Goss, Wifag, KBA, W&H","Lengths":"Various lengths and shapes"},"sku":"C01","price":0,"old":0,"stock":null,"unit":"","hidden":false,"v":2}$j$::jsonb),
 ('c02', $j${"id":"c02","cat":"kites","kind":"part","name":"Web Up Kite with Bowden Cable","img":"k2","desc":"Web up kites with or without Bowden cable, available in various lengths and shapes.","spec":{"Guaranteed tensile load":"120 kg","Option":"With / without Bowden cable"},"sku":"C02","price":0,"old":0,"stock":null,"unit":"","hidden":false,"v":2}$j$::jsonb),
 ('c03', $j${"id":"c03","cat":"kites","kind":"part","name":"Web Up Kite with Magnet","img":"k3","desc":"Magnetic web up kites for fast and secure web threading.","spec":{"Guaranteed tensile load":"120 kg","Option":"Magnet fixing"},"sku":"C03","price":0,"old":0,"stock":null,"unit":"","hidden":false,"v":2}$j$::jsonb),
 ('c04', $j${"id":"c04","cat":"kites","kind":"part","name":"Web Up Kite to Customer Sample","img":"k4","desc":"Web up kites made according to your sample, or modified to your requirements.","spec":{"Guaranteed tensile load":"120 kg","Made to":"Customer sample / requirement"},"sku":"C04","price":0,"old":0,"stock":null,"unit":"","hidden":false,"v":2}$j$::jsonb),
 ('c05', $j${"id":"c05","cat":"washing","kind":"part","name":"Brush Rollers for Blanket Washers","img":"r1","desc":"Suitable brush rollers for blanket washing equipment, with the original fill material and the right journal or closing rings, manufactured to OEM specification. Brushes for plate exposure machines (CTP) and special brushes are also available.","spec":{"Standard":"OEM specification","Fill":"Original fill material","Also":"CTP and special brushes"},"sku":"C05","price":0,"old":0,"stock":null,"unit":"","hidden":false,"v":2}$j$::jsonb),
 ('c06', $j${"id":"c06","cat":"washing","kind":"part","name":"Wash Cloths — Dry & Wet","img":"set","desc":"Dry and wet wash cloths in different qualities.","spec":{"Types":"Dry and wet","Qualities":"Several"},"sku":"C06","price":0,"old":0,"stock":null,"unit":"","hidden":false,"v":2}$j$::jsonb),
 ('c07', $j${"id":"c07","cat":"washing","kind":"part","name":"Wear Components for Washing & Dampening Units","img":"sp","desc":"Cams, gears, slide bearings, blades, filters and seals are subject to permanent wear and must be replaced at intervals. The most common variants are in stock; special parts are made to manufacturer specification for full compatibility.","spec":{"Parts":"Cams, gears, slide bearings, blades, filters, seals","Compatibility":"Manufacturer specification"},"sku":"C07","price":0,"old":0,"stock":null,"unit":"","hidden":false,"v":2}$j$::jsonb),
 ('c08', $j${"id":"c08","cat":"rollers","kind":"part","name":"Ductor, Film, Distribution, Chrome & Ink Rollers","img":"r2","desc":"We repair and manufacture rollers to all specifications with coatings such as ceramic, Rilsan®, chrome, rubber and other materials. Very good print results require high-precision rollers in concentricity and surface finish.","spec":{"Core materials":"Steel, aluminium, CFRP, GRP","Coatings":"Ceramic, Rilsan®, chrome, rubber"},"sku":"C08","price":0,"old":0,"stock":null,"unit":"","hidden":false,"v":2}$j$::jsonb),
 ('c09', $j${"id":"c09","cat":"rollers","kind":"part","name":"Draw & Transport Rollers","img":"r3","desc":"Draw rollers made from optimised material combinations: very high dynamic load capacity, maximum operational smoothness and high wear resistance. Special designs on request.","spec":{"Core":"Steel / aluminium","Coating":"Rubber, polyurethane or Vulcollan®"},"sku":"C09","price":0,"old":0,"stock":null,"unit":"","hidden":false,"v":2}$j$::jsonb),
 ('c10', $j${"id":"c10","cat":"rollers","kind":"part","name":"Drag, Transport & Cutting Rings, Tape Rollers","img":"r4","desc":"Repair and refurbishment of worn rings, and new production of tension elements in various surfaces and versions, from high-quality chromium-alloyed tool steels. CNC-machined, knurled or coated.","spec":{"Material":"Chromium-alloyed tool steel","Versions":"CNC-machined, knurled, coated"},"sku":"C10","price":0,"old":0,"stock":null,"unit":"","hidden":false,"v":2}$j$::jsonb),
 ('c11', $j${"id":"c11","cat":"rollers","kind":"part","name":"Vulcollan® Guide Rails for Sheet Dampening","img":"v1","desc":"Guide rails for sheet dampening on all common web offset presses, made of homogeneous and cellular Vulcollan®, with very high dynamic load capacity, tensile strength, tear resistance and thermal stability.","spec":{"Versions":"Homogeneous · combined with cellular · spring steel with cellular"},"sku":"C11","price":0,"old":0,"stock":null,"unit":"","hidden":false,"v":2}$j$::jsonb),
 ('c12', $j${"id":"c12","cat":"rollers","kind":"part","name":"Bearer Ring Felts","img":"set","desc":"Special material for all common bearer ring felts for optimum function. Made to drawing or customer sample, on request with slots or holes.","spec":{"Made to":"Drawing or customer sample","Options":"Slots or holes on request"},"sku":"C12","price":0,"old":0,"stock":null,"unit":"","hidden":false,"v":2}$j$::jsonb),
 ('c13', $j${"id":"c13","cat":"blades","kind":"part","name":"Folding Blades","img":"bl1","desc":"Folding blades in standard version, with simple or double chamfers, gaps and holes. Different coatings or special usage-based materials on request.","spec":{"Versions":"Standard, single / double chamfer, gaps, holes","Coatings":"On request"},"sku":"C13","price":0,"old":0,"stock":null,"unit":"","hidden":false,"v":2}$j$::jsonb),
 ('c14', $j${"id":"c14","cat":"blades","kind":"part","name":"Cutter, Perforating & Rotary Blades, Book Spine Milling Cutters","img":"bl2","desc":"Cutting blades for sawing and perforating cuts. Tooth pitches and punch-outs to drawing or customer sample. Replacement blades for all common rotary cutters and book spine milling cutters.","spec":{"Brands":"Gämmler, Rima, Müller Martini, Polar","Service":"Incl. regrinding service"},"sku":"C14","price":0,"old":0,"stock":null,"unit":"","hidden":false,"v":2}$j$::jsonb),
 ('c15', $j${"id":"c15","cat":"blades","kind":"part","name":"Circular & Perforating Circular Blades","img":"bl3","desc":"Circular blades in steel, HSS, special steel, carbide-coated steel or solid carbide. Chamfers, grooves, holes and tooth shapes to drawing or sample.","spec":{"Outer diameter":"20–350 mm","Material":"Steel, HSS, special steel, carbide"},"sku":"C15","price":0,"old":0,"stock":null,"unit":"","hidden":false,"v":2}$j$::jsonb),
 ('c16', $j${"id":"c16","cat":"blades","kind":"service","name":"Blade Grinding Service","img":"bl2","desc":"We resharpen and straighten your knives for long-term use.","spec":{"Service":"Resharpening and straightening"},"sku":"C16","price":0,"old":0,"stock":null,"unit":"","hidden":false,"v":2}$j$::jsonb),
 ('c17', $j${"id":"c17","cat":"folding","kind":"part","name":"Pins & Pin Holders for Folders","img":"pin","desc":"For almost all common folders the right pins and holders are available directly from our warehouse. Custom-made products on request to drawings or customer samples.","spec":{"Availability":"From warehouse","Custom":"To drawing or sample"},"sku":"C17","price":0,"old":0,"stock":null,"unit":"","hidden":false,"v":2}$j$::jsonb),
 ('c18', $j${"id":"c18","cat":"folding","kind":"part","name":"Cutting Bars & Folding Jaws","img":"b1","desc":"An important wear part for the entire cutting system, in all standard sizes, qualities and any hardness from stock. Highly abrasion-resistant and tough with a long service life. Shortened and chamfered on request.","spec":{"Materials":"Vulcollan® 92° Shore · Polyurethane 80/85/90/95° Shore"},"sku":"C18","price":0,"old":0,"stock":null,"unit":"","hidden":false,"v":2}$j$::jsonb),
 ('c19', $j${"id":"c19","cat":"folding","kind":"part","name":"Folding & Counterfolding Plates","img":"bl1","desc":"Folding and counterfolding plates in tungsten carbide, ceramic or Vulcollan® coatings, with tight tolerances in thickness, height and parallelism. Worn folding flaps can be reconditioned after technical inspection.","spec":{"Coatings":"Tungsten carbide, ceramics, Vulcollan®","Service":"Repair and reconditioning"},"sku":"C19","price":0,"old":0,"stock":null,"unit":"","hidden":false,"v":2}$j$::jsonb),
 ('c20', $j${"id":"c20","cat":"folding","kind":"part","name":"Stitcher & Stapling Parts","img":"st","desc":"Wear and spare parts for all common rotary and saddle stitchers, produced at our Frankenthal plant: plungers, wire bending and feeding rolls, wire rests (also with carbide), feeding jaws, cutting jets, clamping blocks, guides, stitch forks, side plates and leaf springs.","spec":{"Brands":"KBA, Tolerans, MAN, Müller Martini","Designs":"Various wire thicknesses and staple widths"},"sku":"C20","price":0,"old":0,"stock":null,"unit":"","hidden":false,"v":2}$j$::jsonb),
 ('c21', $j${"id":"c21","cat":"parts","kind":"part","name":"Technical Plastic Mouldings","img":"pl","desc":"Mouldings made of thermoplastic material using cutting-edge production technology, in plastics such as Sgrün, PAG and POM.","spec":{"Materials":"Sgrün, PAG, POM and others"},"sku":"C21","price":0,"old":0,"stock":null,"unit":"","hidden":false,"v":2}$j$::jsonb),
 ('c22', $j${"id":"c22","cat":"parts","kind":"part","name":"Special Parts & Accessory Reworking","img":"sp","desc":"Individual parts as a matter of course: folding tables, barrels for reel splicers, gears, holders, former noses, eccentric bolts, curves and springs.","spec":{"Examples":"Folding tables, gears, holders, former noses, eccentric bolts, springs"},"sku":"C22","price":0,"old":0,"stock":null,"unit":"","hidden":false,"v":2}$j$::jsonb),
 ('c23', $j${"id":"c23","cat":"parts","kind":"part","name":"Sheetfed & Packaging Machine Parts","img":"set","desc":"Parts from metal, plastic and all common materials for sheetfed and packaging machines: sealing and washing squeegees, perforated belts, brushes, suction cups and more. Special designs to customer requirements.","spec":{"Materials":"Metal, plastic, all common materials"},"sku":"C23","price":0,"old":0,"stock":null,"unit":"","hidden":false,"v":2}$j$::jsonb),
 ('c24', $j${"id":"c24","cat":"electrical","kind":"service","name":"Servo Motor Repair","img":"e1","desc":"Systematic replacement of wearing parts on servo motors, exchange of bearings, inspection and reading of encoders, and thorough cleaning.","spec":{"Brands":"ABB, Baumüller, Bosch Rexroth, Siemens, Lenze, Elau, B&R","Estimate":"Free","Warranty":"6 months on the repair"},"sku":"C24","price":0,"old":0,"stock":null,"unit":"","hidden":false,"v":2}$j$::jsonb),
 ('c25', $j${"id":"c25","cat":"electrical","kind":"service","name":"PLC, Industrial PC & Terminal Repair","img":"e2","desc":"Repair of programmed controls, terminals and industrial PCs. Free disposal in case of uneconomical repair.","spec":{"Brands":"Siemens, Allen Bradley, B&R, Schneider and more","Estimate":"Free","Warranty":"6 months on the repair"},"sku":"C25","price":0,"old":0,"stock":null,"unit":"","hidden":false,"v":2}$j$::jsonb),
 ('c26', $j${"id":"c26","cat":"electrical","kind":"service","name":"Frequency Converter, Inverter & Drive Repair","img":"e3","desc":"Repair of frequency converters, inverters, cards and control units for printing machines.","spec":{"Brands":"ABB, Baumüller, Bosch Rexroth, Lenze, Elau","Estimate":"Free","Warranty":"6 months on the repair"},"sku":"C26","price":0,"old":0,"stock":null,"unit":"","hidden":false,"v":2}$j$::jsonb),
 ('c27', $j${"id":"c27","cat":"electrical","kind":"service","name":"Electronic Board, Encoder & Tachometer Repair","img":"e4","desc":"Repair on component level with or without circuit diagrams, also for discontinued components. Replacement of defective components and inspection of solder joints.","spec":{"Level":"Component level","Estimate":"Free","Warranty":"6 months on the repair"},"sku":"C27","price":0,"old":0,"stock":null,"unit":"","hidden":false,"v":2}$j$::jsonb),
 ('c28', $j${"id":"c28","cat":"manufacturing","kind":"service","name":"5-Axis CNC Milling","img":"c1","desc":"Simple and complex milled parts for serial production and individual pieces. 5-axis simultaneous machining with CAD/CAM, quick-action clamping and modular tool changing, in a single setting.","spec":{"System":"5-axis simultaneous","Files":"CAD files, or drawings"},"sku":"C28","price":0,"old":0,"stock":null,"unit":"","hidden":false,"v":2}$j$::jsonb),
 ('c29', $j${"id":"c29","cat":"manufacturing","kind":"service","name":"Water Jet Cutting","img":"c2","desc":"We cut virtually any material up to 80 mm at approx. 3,800 bar, with a pure water jet or an abrasive-water jet, in 5 cutting qualities.","spec":{"Pressure":"approx. 3,800 bar","Thickness":"Up to 80 mm","Files":"DXF, DWG"},"sku":"C29","price":0,"old":0,"stock":null,"unit":"","hidden":false,"v":2}$j$::jsonb),
 ('c30', $j${"id":"c30","cat":"manufacturing","kind":"service","name":"3D Metal Printing","img":"c3","desc":"A high-performance 1,000 watt laser system usable universally for different materials, combinable with conventional machining.","spec":{"Laser":"1,000 W","Combination":"3D printing + conventional machining"},"sku":"C30","price":0,"old":0,"stock":null,"unit":"","hidden":false,"v":2}$j$::jsonb),
 ('c31', $j${"id":"c31","cat":"manufacturing","kind":"service","name":"Maintenance & Overhaul","img":"st","desc":"Repair, maintenance and overhaul worldwide: stitchers (KBA, MAN, Tolerans) at your site or at our Frankenthal premises, folders, printing units, blanket washing systems (OxyDry, Elletra, Baldwin, Rotoclean) and ink pumps (Betz, Lincoln).","spec":{"Assemblies":"Stitchers, folders, printing units, washing systems, ink pumps"},"sku":"C31","price":0,"old":0,"stock":null,"unit":"","hidden":false,"v":2}$j$::jsonb)
on conflict (id) do nothing;

-- 7) CHECK -------------------------------------------------------------------
select 'users' as tbl, count(*) from public.users
union all select 'products', count(*) from public.products
union all select 'orders',   count(*) from public.orders
union all select 'settings', count(*) from public.settings;

-- 8) Tell the API (PostgREST) to reload the table structure, otherwise the website
--    may keep seeing the old columns ("column products.data does not exist").
notify pgrst, 'reload schema';

-- OPTIONAL: wipe everything and start over (run BEFORE the seed part)
-- truncate public.orders, public.products, public.settings, public.users;
