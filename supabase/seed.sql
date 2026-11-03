-- ============================================================================
-- WiiEvent seed — reference & sample operating data for development/staging.
-- Idempotent (fixed UUIDs + on conflict). No auth users: create them with
-- `pnpm --filter @wiievent/admin create-admin` (uses the service role key).
-- ============================================================================

-- Warehouse
insert into public.warehouses (id, code, name, address_line1, city, country, phone, is_default) values
  ('00000000-0000-4000-8000-000000000101', 'WH-TUN', 'Entrepôt Tunis', 'Zone industrielle Charguia II', 'Tunis', 'TN', '+216 70 000 000', true)
on conflict (id) do nothing;
insert into public.warehouse_locations (id, warehouse_id, code, name, kind) values
  ('00000000-0000-4000-8000-000000000111', '00000000-0000-4000-8000-000000000101', 'A1', 'Zone A — Son', 'ZONE'),
  ('00000000-0000-4000-8000-000000000112', '00000000-0000-4000-8000-000000000101', 'B1', 'Zone B — Lumière & LED', 'ZONE'),
  ('00000000-0000-4000-8000-000000000113', '00000000-0000-4000-8000-000000000101', 'C1', 'Zone C — Mobilier', 'ZONE'),
  ('00000000-0000-4000-8000-000000000114', '00000000-0000-4000-8000-000000000101', 'Y1', 'Cour — Structures', 'YARD')
on conflict (id) do nothing;

-- Categories
insert into public.equipment_categories (id, name, slug, icon, sort_order) values
  ('00000000-0000-4000-8000-000000000201', 'Sound systems', 'sound-systems', 'speaker', 1),
  ('00000000-0000-4000-8000-000000000202', 'Speakers & amplifiers', 'speakers-amplifiers', 'radio', 2),
  ('00000000-0000-4000-8000-000000000203', 'Lighting', 'lighting', 'lightbulb', 3),
  ('00000000-0000-4000-8000-000000000204', 'LED screens', 'led-screens', 'monitor-play', 4),
  ('00000000-0000-4000-8000-000000000205', 'Video', 'video', 'video', 5),
  ('00000000-0000-4000-8000-000000000206', 'Stages & trusses', 'stages-trusses', 'drama', 6),
  ('00000000-0000-4000-8000-000000000207', 'Furniture', 'furniture', 'armchair', 7),
  ('00000000-0000-4000-8000-000000000208', 'Tables & chairs', 'tables-chairs', 'table', 8),
  ('00000000-0000-4000-8000-000000000209', 'Decoration', 'decoration', 'flower-2', 9),
  ('00000000-0000-4000-8000-000000000210', 'Tents & structures', 'tents-structures', 'tent', 10),
  ('00000000-0000-4000-8000-000000000211', 'Cables & accessories', 'cables-accessories', 'cable', 11)
on conflict (id) do nothing;

-- Equipment (bulk)
insert into public.equipment (id, sku, name, slug, category_id, short_description, tracking_type, unit, replacement_value, weight_kg, power_watts, is_featured, tags) values
  ('00000000-0000-4000-8000-000000000301', 'CHR-BANQ-001', 'Chaise banquet blanche', 'chaise-banquet-blanche', '00000000-0000-4000-8000-000000000208', 'Chaise de réception empilable, housse blanche', 'BULK', 'piece', 45, 4.5, null, true, '{wedding,corporate}'),
  ('00000000-0000-4000-8000-000000000302', 'CHR-NAPO-001', 'Chaise Napoléon transparente', 'chaise-napoleon-transparente', '00000000-0000-4000-8000-000000000208', 'Chaise Napoléon polycarbonate', 'BULK', 'piece', 70, 3.8, null, false, '{wedding}'),
  ('00000000-0000-4000-8000-000000000303', 'TBL-ROND-180', 'Table ronde 180 cm', 'table-ronde-180', '00000000-0000-4000-8000-000000000208', 'Table ronde 10 personnes', 'BULK', 'piece', 180, 22, null, false, '{wedding,corporate}'),
  ('00000000-0000-4000-8000-000000000304', 'TBL-MANGE-001', 'Mange-debout', 'mange-debout', '00000000-0000-4000-8000-000000000208', 'Table haute Ø70', 'BULK', 'piece', 120, 9, null, false, '{cocktail}'),
  ('00000000-0000-4000-8000-000000000305', 'SPK-12A-001', 'Enceinte active 12" 1000 W', 'enceinte-active-12', '00000000-0000-4000-8000-000000000202', 'Enceinte amplifiée 12 pouces', 'BULK', 'piece', 1400, 16, 1000, true, '{sound}'),
  ('00000000-0000-4000-8000-000000000306', 'SUB-18A-001', 'Caisson de basses 18" actif', 'caisson-basses-18', '00000000-0000-4000-8000-000000000202', 'Subwoofer actif 18 pouces', 'BULK', 'piece', 2200, 38, 1600, false, '{sound}'),
  ('00000000-0000-4000-8000-000000000307', 'MIC-WL-001', 'Micro HF main', 'micro-hf-main', '00000000-0000-4000-8000-000000000201', 'Micro sans fil UHF avec récepteur', 'BULK', 'piece', 650, 1.2, 10, false, '{sound,conference}'),
  ('00000000-0000-4000-8000-000000000308', 'LGT-PAR-001', 'Projecteur PAR LED RGBW', 'par-led-rgbw', '00000000-0000-4000-8000-000000000203', 'PAR LED 18×10 W', 'BULK', 'piece', 380, 3.5, 180, true, '{lighting}'),
  ('00000000-0000-4000-8000-000000000309', 'LGT-WASH-001', 'Barre LED wash 1 m', 'barre-led-wash', '00000000-0000-4000-8000-000000000203', 'Barre LED RGBW 1 m', 'BULK', 'piece', 420, 4, 120, false, '{lighting,decor}'),
  ('00000000-0000-4000-8000-000000000310', 'TRS-290-2M', 'Structure alu 290 — 2 m', 'truss-290-2m', '00000000-0000-4000-8000-000000000206', 'Poutre carrée 290 mm, 2 m', 'BULK', 'piece', 350, 11, null, false, '{structure}'),
  ('00000000-0000-4000-8000-000000000311', 'STG-DECK-2X1', 'Praticable 2×1 m', 'praticable-2x1', '00000000-0000-4000-8000-000000000206', 'Plateau de scène 2×1 m, pieds réglables', 'BULK', 'piece', 480, 35, null, true, '{stage}'),
  ('00000000-0000-4000-8000-000000000312', 'TNT-5X5', 'Tente 5×5 m', 'tente-5x5', '00000000-0000-4000-8000-000000000210', 'Tente pagode 5×5 m blanche', 'BULK', 'piece', 2800, 120, null, false, '{tent,outdoor}'),
  ('00000000-0000-4000-8000-000000000313', 'DEC-LNG-001', 'Salon lounge (canapé + 2 fauteuils + table)', 'salon-lounge', '00000000-0000-4000-8000-000000000207', 'Ensemble lounge blanc', 'BULK', 'set', 1500, 60, null, true, '{lounge,vip}'),
  ('00000000-0000-4000-8000-000000000314', 'CAB-XLR-10', 'Câble XLR 10 m', 'cable-xlr-10', '00000000-0000-4000-8000-000000000211', 'Câble micro XLR 10 m', 'BULK', 'piece', 25, 0.4, null, false, '{cable}'),
  ('00000000-0000-4000-8000-000000000315', 'PWR-DIST-32', 'Coffret électrique 32 A', 'coffret-32a', '00000000-0000-4000-8000-000000000211', 'Distribution électrique 32 A → 6×16 A', 'BULK', 'piece', 900, 12, null, false, '{power}'),
  ('00000000-0000-4000-8000-000000000316', 'DEC-ARCH-001', 'Arche florale', 'arche-florale', '00000000-0000-4000-8000-000000000209', 'Arche décorative 2.4 m', 'BULK', 'piece', 600, 25, null, false, '{wedding,decor}')
on conflict (id) do nothing;

-- Equipment (serialized)
insert into public.equipment (id, sku, name, slug, category_id, short_description, tracking_type, unit, replacement_value, weight_kg, power_watts, is_featured, requires_operator, setup_minutes, tags) values
  ('00000000-0000-4000-8000-000000000321', 'LED-P39-PNL', 'Panneau LED P3.9 500×500', 'panneau-led-p39', '00000000-0000-4000-8000-000000000204', 'Dalle LED indoor/outdoor P3.9', 'SERIALIZED', 'piece', 1800, 8, 150, true, true, 15, '{led,video}'),
  ('00000000-0000-4000-8000-000000000322', 'LGT-MH-BEAM', 'Lyre Beam 230 W', 'lyre-beam-230', '00000000-0000-4000-8000-000000000203', 'Moving head beam 7R', 'SERIALIZED', 'piece', 2600, 18, 350, true, false, 10, '{lighting,show}'),
  ('00000000-0000-4000-8000-000000000323', 'VID-PROJ-10K', 'Vidéoprojecteur 10 000 lm', 'videoprojecteur-10k', '00000000-0000-4000-8000-000000000205', 'Projecteur laser 10K lumens', 'SERIALIZED', 'piece', 9000, 22, 800, false, true, 30, '{video,conference}'),
  ('00000000-0000-4000-8000-000000000324', 'SND-MIX-32', 'Console numérique 32 canaux', 'console-32', '00000000-0000-4000-8000-000000000201', 'Console de mixage numérique', 'SERIALIZED', 'piece', 7500, 20, 120, false, true, 30, '{sound}')
on conflict (id) do nothing;

-- Pricing (TND)
insert into public.equipment_pricing (equipment_id, daily_price, weekend_price, weekly_price, deposit_amount)
select e.id, p.daily, p.weekend, p.weekly, p.deposit
from (values
  ('CHR-BANQ-001', 4.000, 7.000, 18.000, 10.000), ('CHR-NAPO-001', 6.000, 10.000, 28.000, 15.000), ('TBL-ROND-180', 18.000, 30.000, 80.000, 40.000),
  ('TBL-MANGE-001', 15.000, 25.000, 65.000, 30.000), ('SPK-12A-001', 90.000, 150.000, 400.000, 300.000), ('SUB-18A-001', 140.000, 230.000, 620.000, 500.000),
  ('MIC-WL-001', 45.000, 75.000, 200.000, 150.000), ('LGT-PAR-001', 25.000, 42.000, 110.000, 80.000), ('LGT-WASH-001', 30.000, 50.000, 130.000, 90.000),
  ('TRS-290-2M', 20.000, 34.000, 90.000, 70.000), ('STG-DECK-2X1', 35.000, 60.000, 150.000, 100.000), ('TNT-5X5', 350.000, 550.000, 1500.000, 600.000),
  ('DEC-LNG-001', 180.000, 300.000, 800.000, 400.000), ('CAB-XLR-10', 3.000, 5.000, 12.000, 5.000), ('PWR-DIST-32', 60.000, 100.000, 260.000, 200.000),
  ('DEC-ARCH-001', 120.000, 200.000, 500.000, 150.000), ('LED-P39-PNL', 60.000, 100.000, 260.000, 400.000), ('LGT-MH-BEAM', 120.000, 200.000, 520.000, 600.000),
  ('VID-PROJ-10K', 450.000, 750.000, 2000.000, 2000.000), ('SND-MIX-32', 350.000, 580.000, 1500.000, 1500.000)
) p(sku, daily, weekend, weekly, deposit)
join public.equipment e on e.sku = p.sku
where not exists (select 1 from public.equipment_pricing x where x.equipment_id = e.id);

-- Stock: bulk receipts
insert into public.inventory_movements (equipment_id, warehouse_id, movement_type, quantity, reason)
select e.id, '00000000-0000-4000-8000-000000000101', 'RECEIPT', s.qty, 'Initial stock (seed)'
from (values
  ('CHR-BANQ-001', 400), ('CHR-NAPO-001', 200), ('TBL-ROND-180', 40), ('TBL-MANGE-001', 30), ('SPK-12A-001', 16), ('SUB-18A-001', 8), ('MIC-WL-001', 12),
  ('LGT-PAR-001', 48), ('LGT-WASH-001', 24), ('TRS-290-2M', 40), ('STG-DECK-2X1', 36), ('TNT-5X5', 6), ('DEC-LNG-001', 8), ('CAB-XLR-10', 80), ('PWR-DIST-32', 6), ('DEC-ARCH-001', 4)
) s(sku, qty)
join public.equipment e on e.sku = s.sku
where not exists (select 1 from public.inventory_balances b where b.equipment_id = e.id);

-- Stock: serialized assets
insert into public.inventory_assets (equipment_id, warehouse_id, location_id, asset_tag, serial_number, purchase_date, purchase_price, next_maintenance_at)
select e.id, '00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000112', a.tag, a.serial, date '2025-03-15', a.price, current_date + 90
from (
  select 'LED-P39-PNL' sku, 'LED-' || lpad(g::text, 3, '0') tag, 'P39-2025-' || lpad(g::text, 4, '0') serial, 1800::numeric price from generate_series(1, 24) g
  union all select 'LGT-MH-BEAM', 'BEAM-' || lpad(g::text, 2, '0'), 'MHB-2025-' || lpad(g::text, 4, '0'), 2600 from generate_series(1, 8) g
  union all select 'VID-PROJ-10K', 'PROJ-' || lpad(g::text, 2, '0'), 'VP10K-' || lpad(g::text, 4, '0'), 9000 from generate_series(1, 2) g
  union all select 'SND-MIX-32', 'MIX-' || lpad(g::text, 2, '0'), 'MX32-' || lpad(g::text, 4, '0'), 7500 from generate_series(1, 2) g
) a
join public.equipment e on e.sku = a.sku
where not exists (select 1 from public.inventory_assets x where x.asset_tag = a.tag);

-- Price rules
insert into public.equipment_price_rules (name, rule_type, category_id, min_quantity, percent_adjustment, priority)
select 'Volume discount — 100+ chairs', 'VOLUME_DISCOUNT', '00000000-0000-4000-8000-000000000208', 100, -10, 10
where not exists (select 1 from public.equipment_price_rules where name = 'Volume discount — 100+ chairs');
insert into public.equipment_price_rules (name, rule_type, min_days, percent_adjustment, priority)
select 'Long rental — 14+ days', 'DURATION_DISCOUNT', 14, -15, 20
where not exists (select 1 from public.equipment_price_rules where name = 'Long rental — 14+ days');
insert into public.equipment_price_rules (name, rule_type, customer_type, percent_adjustment, priority)
select 'Agency partner rate', 'CUSTOMER_TYPE_DISCOUNT', 'AGENCY', -8, 30
where not exists (select 1 from public.equipment_price_rules where name = 'Agency partner rate');

-- Suppliers
insert into public.suppliers (id, name, category, email, phone, payment_terms_days, is_preferred) values
  ('00000000-0000-4000-8000-000000000401', 'Traiteur Dar El Medina', 'CATERING', 'contact@darelmedina.tn', '+216 71 111 111', 15, true),
  ('00000000-0000-4000-8000-000000000402', 'Sécurité Protect+', 'SECURITY', 'ops@protectplus.tn', '+216 71 222 222', 30, false),
  ('00000000-0000-4000-8000-000000000403', 'Fleurs & Design Carthage', 'DECORATION', 'hello@fleursdesign.tn', '+216 71 333 333', 30, true),
  ('00000000-0000-4000-8000-000000000404', 'Transport Logistix', 'TRANSPORT', 'dispatch@logistix.tn', '+216 71 444 444', 30, false)
on conflict (id) do nothing;
insert into public.supplier_services (supplier_id, category, name) values
  ('00000000-0000-4000-8000-000000000401', 'CATERING', 'Cocktail dînatoire'), ('00000000-0000-4000-8000-000000000401', 'CATERING', 'Dîner assis'),
  ('00000000-0000-4000-8000-000000000402', 'SUPPLIER', 'Agent de sécurité (par agent / 8 h)'),
  ('00000000-0000-4000-8000-000000000403', 'DECORATION', 'Composition florale'), ('00000000-0000-4000-8000-000000000404', 'LOGISTICS', 'Camion 20 m³ + chauffeur')
on conflict do nothing;
insert into public.supplier_rate_cards (supplier_id, name, unit, unit_cost) values
  ('00000000-0000-4000-8000-000000000401', 'Cocktail dînatoire', 'person', 45.000), ('00000000-0000-4000-8000-000000000401', 'Dîner assis 3 services', 'person', 85.000),
  ('00000000-0000-4000-8000-000000000402', 'Agent de sécurité 8 h', 'shift', 120.000), ('00000000-0000-4000-8000-000000000403', 'Composition florale table', 'piece', 60.000),
  ('00000000-0000-4000-8000-000000000404', 'Camion 20 m³ aller-retour Tunis', 'trip', 180.000)
on conflict do nothing;

-- Vehicles
insert into public.vehicles (id, code, name, plate_number, vehicle_type, capacity_kg, capacity_m3) values
  ('00000000-0000-4000-8000-000000000501', 'VH-01', 'Camion 20 m³', '220 TU 1234', 'TRUCK', 3500, 20),
  ('00000000-0000-4000-8000-000000000502', 'VH-02', 'Fourgon 12 m³', '221 TU 5678', 'VAN', 1200, 12)
on conflict (id) do nothing;

-- Staff
insert into public.employees (id, first_name, last_name, email, phone, job_title, department, hourly_cost, daily_cost) values
  ('00000000-0000-4000-8000-000000000601', 'Karim', 'Ben Salah', 'karim@wiievent.com', '+216 20 000 001', 'Chef technicien son', 'TECHNICAL', 25.000, 180.000),
  ('00000000-0000-4000-8000-000000000602', 'Sana', 'Trabelsi', 'sana@wiievent.com', '+216 20 000 002', 'Chef de projet événementiel', 'PRODUCTION', 30.000, 220.000),
  ('00000000-0000-4000-8000-000000000603', 'Mehdi', 'Jaziri', 'mehdi@wiievent.com', '+216 20 000 003', 'Magasinier / chauffeur', 'LOGISTICS', 15.000, 110.000)
on conflict (id) do nothing;
insert into public.freelancers (id, first_name, last_name, email, phone, specialty, daily_rate, hourly_rate, city) values
  ('00000000-0000-4000-8000-000000000611', 'Yassine', 'Gharbi', 'yassine.light@gmail.com', '+216 22 000 011', 'Lighting designer', 250.000, 35.000, 'Tunis'),
  ('00000000-0000-4000-8000-000000000612', 'Amira', 'Chaabane', 'amira.stage@gmail.com', '+216 22 000 012', 'Stage manager', 220.000, 30.000, 'Sousse'),
  ('00000000-0000-4000-8000-000000000613', 'Walid', 'Mansour', 'walid.led@gmail.com', '+216 22 000 013', 'LED technician', 200.000, 28.000, 'Tunis')
on conflict (id) do nothing;
insert into public.staff_skills (staff_type, staff_id, skill_code, level) values
  ('EMPLOYEE', '00000000-0000-4000-8000-000000000601', 'sound_engineer', 5), ('EMPLOYEE', '00000000-0000-4000-8000-000000000602', 'event_manager', 5),
  ('EMPLOYEE', '00000000-0000-4000-8000-000000000603', 'driver', 4), ('EMPLOYEE', '00000000-0000-4000-8000-000000000603', 'stage_hand', 3),
  ('FREELANCER', '00000000-0000-4000-8000-000000000611', 'lighting_technician', 5), ('FREELANCER', '00000000-0000-4000-8000-000000000612', 'stage_manager', 4),
  ('FREELANCER', '00000000-0000-4000-8000-000000000613', 'led_technician', 4)
on conflict do nothing;
insert into public.drivers (staff_type, staff_id, license_number, license_categories, phone) values
  ('EMPLOYEE', '00000000-0000-4000-8000-000000000603', 'TN-DRV-0001', '{B,C}', '+216 20 000 003')
on conflict do nothing;

-- Customers
insert into public.customers (id, type, display_name, legal_name, tax_id, email, phone, industry, payment_terms_days, tags) values
  ('00000000-0000-4000-8000-000000000701', 'COMPANY', 'Banque Atlas', 'Banque Atlas SA', '1234567/A/M/000', 'events@banqueatlas.tn', '+216 71 900 100', 'Banking', 45, '{corporate,vip}'),
  ('00000000-0000-4000-8000-000000000702', 'AGENCY', 'Agence Lumen Events', 'Lumen Events SARL', '7654321/B/M/000', 'prod@lumen.tn', '+216 71 900 200', 'Events agency', 30, '{agency}'),
  ('00000000-0000-4000-8000-000000000703', 'INDIVIDUAL', 'Nadia Hammami', null, null, 'nadia.hammami@gmail.com', '+216 98 000 300', null, 0, '{wedding}'),
  ('00000000-0000-4000-8000-000000000704', 'VENUE', 'Palais des Congrès de Tunis', 'Palais des Congrès', '1122334/C/M/000', 'technique@palaiscongres.tn', '+216 71 900 400', 'Venue', 30, '{venue}')
on conflict (id) do nothing;
insert into public.customer_contacts (customer_id, first_name, last_name, job_title, email, phone, is_primary, receives_invoices) values
  ('00000000-0000-4000-8000-000000000701', 'Leila', 'Bouazizi', 'Responsable communication', 'l.bouazizi@banqueatlas.tn', '+216 71 900 101', true, true),
  ('00000000-0000-4000-8000-000000000702', 'Omar', 'Khelifi', 'Directeur de production', 'omar@lumen.tn', '+216 71 900 201', true, true),
  ('00000000-0000-4000-8000-000000000703', 'Nadia', 'Hammami', null, 'nadia.hammami@gmail.com', '+216 98 000 300', true, true),
  ('00000000-0000-4000-8000-000000000704', 'Fathi', 'Mrad', 'Régisseur', 'f.mrad@palaiscongres.tn', '+216 71 900 401', true, false)
on conflict do nothing;
insert into public.customer_addresses (customer_id, label, line1, city, postal_code, country, is_default, is_billing) values
  ('00000000-0000-4000-8000-000000000701', 'Siège', 'Avenue Habib Bourguiba 12', 'Tunis', '1000', 'TN', true, true),
  ('00000000-0000-4000-8000-000000000702', 'Bureau', 'Rue du Lac Léman, Les Berges du Lac', 'Tunis', '1053', 'TN', true, true),
  ('00000000-0000-4000-8000-000000000703', 'Domicile', 'Rue des Jasmins 5', 'La Marsa', '2078', 'TN', true, true),
  ('00000000-0000-4000-8000-000000000704', 'Site', 'Avenue Mohamed V', 'Tunis', '1002', 'TN', true, true)
on conflict do nothing;
