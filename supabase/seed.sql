-- =============================================================================
-- Seed data: reference tables only (no fake users/orders).
-- Run automatically by `supabase db reset`.
-- =============================================================================

insert into public.delivery_zones (code, name, name_ar, governorate, fee, eta_hours_min, eta_hours_max, sort_order) values
  ('cairo',        'Cairo',         'القاهرة',     'Cairo', 7500, 24, 48, 1),
  ('sheikh_zayed', 'Sheikh Zayed',  'الشيخ زايد',  'Giza',  6000, 24, 48, 2),
  ('october',      '6th of October','٦ أكتوبر',    'Giza',  6000, 24, 48, 3)
on conflict (code) do nothing;

insert into public.subscription_plans (code, name, price_usd_cents, price, interval_months, max_active_submissions,
                                       tier, monthly_submission_limit, commission_bps, min_photos, sort_order, perks) values
  ('seller_monthly', 'Standard', 500, 25000, 1, 30, 'standard', 30, null, 3, 1,
   '["Submit up to 30 items a month", "Authentication, grading & studio photography", "Fixed-price and auction listings", "Seller dashboard & payouts"]'),
  ('seller_premium', 'Premium', 1500, 75000, 1, 100, 'premium', 100, 800, 6, 2,
   '["Submit up to 100 items a month", "Priority inspection: your items go to the front of every queue", "Premium photography: at least 6 photos with detail close-ups", "50% off delivery for your buyers", "Lower commission: 8% instead of 10%", "Premium seller badge on your listings"]')
on conflict (code) do update set
  name = excluded.name, max_active_submissions = excluded.max_active_submissions, tier = excluded.tier,
  monthly_submission_limit = excluded.monthly_submission_limit, commission_bps = excluded.commission_bps,
  min_photos = excluded.min_photos, sort_order = excluded.sort_order, perks = excluded.perks;

insert into public.brands (name, slug, tier, requires_expert_auth) values
  ('Nike', 'nike', 'premium', false), ('Adidas', 'adidas', 'premium', false),
  ('Zara', 'zara', 'mainstream', false), ('H&M', 'h-and-m', 'mainstream', false),
  ('Massimo Dutti', 'massimo-dutti', 'premium', false), ('Levi''s', 'levis', 'premium', false),
  ('Ralph Lauren', 'ralph-lauren', 'premium', false), ('Tommy Hilfiger', 'tommy-hilfiger', 'premium', false),
  ('Lacoste', 'lacoste', 'premium', false), ('New Balance', 'new-balance', 'premium', false),
  ('Jordan', 'jordan', 'premium', true), ('Yeezy', 'yeezy', 'luxury', true),
  ('Gucci', 'gucci', 'luxury', true), ('Louis Vuitton', 'louis-vuitton', 'luxury', true),
  ('Prada', 'prada', 'luxury', true), ('Chanel', 'chanel', 'luxury', true),
  ('Dior', 'dior', 'luxury', true), ('Balenciaga', 'balenciaga', 'luxury', true),
  ('Hermès', 'hermes', 'luxury', true), ('Rolex', 'rolex', 'luxury', true)
on conflict (slug) do nothing;

with top as (
  insert into public.categories (name, name_ar, slug, gender, sort_order) values
    ('Men',         'رجال',    'men',         'men',    1),
    ('Women',       'نساء',    'women',       'women',  2),
    ('Shoes',       'أحذية',   'shoes',       'unisex', 3),
    ('Bags',        'حقائب',   'bags',        'unisex', 4),
    ('Accessories', 'إكسسوارات','accessories', 'unisex', 5)
  on conflict (slug) do update set name = excluded.name
  returning id, slug
)
insert into public.categories (parent_id, name, slug, gender, measurement_template, sort_order)
select t.id, c.name, c.slug, c.gender::public.gender_target, c.tpl::text[], c.sort
from top t join (values
  ('men', 'Men T-Shirts',   'men-t-shirts',   'men',   '{chest,length,shoulder,sleeve}', 1),
  ('men', 'Men Shirts',     'men-shirts',     'men',   '{chest,length,shoulder,sleeve}', 2),
  ('men', 'Men Hoodies',    'men-hoodies',    'men',   '{chest,length,shoulder,sleeve}', 3),
  ('men', 'Men Jackets',    'men-jackets',    'men',   '{chest,length,shoulder,sleeve}', 4),
  ('men', 'Men Jeans',      'men-jeans',      'men',   '{waist,inseam,rise,thigh,leg_opening}', 5),
  ('women', 'Women Tops',   'women-tops',     'women', '{chest,length,shoulder}', 1),
  ('women', 'Women Dresses','women-dresses',  'women', '{chest,waist,length}', 2),
  ('women', 'Women Jeans',  'women-jeans',    'women', '{waist,hip,inseam,rise}', 3),
  ('women', 'Women Jackets','women-jackets',  'women', '{chest,length,shoulder,sleeve}', 4),
  ('shoes', 'Sneakers',     'sneakers',       'unisex','{insole_length,width}', 1),
  ('shoes', 'Formal Shoes', 'formal-shoes',   'unisex','{insole_length,width}', 2),
  ('shoes', 'Heels',        'heels',          'women', '{insole_length,heel_height}', 3),
  ('bags', 'Handbags',      'handbags',       'women', '{width,height,depth,strap_drop}', 1),
  ('bags', 'Backpacks',     'backpacks',      'unisex','{width,height,depth}', 2),
  ('bags', 'Crossbody',     'crossbody',      'unisex','{width,height,depth,strap_drop}', 3),
  ('accessories', 'Watches',    'watches',    'unisex','{case_diameter,band_width}', 1),
  ('accessories', 'Sunglasses', 'sunglasses', 'unisex','{lens_width,bridge,temple_length}', 2),
  ('accessories', 'Belts',      'belts',      'unisex','{length,width}', 3),
  ('accessories', 'Wallets',    'wallets',    'unisex','{width,height}', 4)
) as c(parent, name, slug, gender, tpl, sort) on c.parent = t.slug
on conflict (slug) do nothing;

-- Arabic names (same as migration 0014, which runs before this seed on a fresh database).
update public.categories c set name_ar = v.ar
from (values
  ('men', 'رجال'), ('women', 'نساء'), ('shoes', 'أحذية'), ('bags', 'حقائب'), ('accessories', 'إكسسوارات'),
  ('men-t-shirts', 'تيشيرتات رجالي'), ('men-shirts', 'قمصان رجالي'), ('men-hoodies', 'هوديز رجالي'),
  ('men-jackets', 'جواكت رجالي'), ('men-jeans', 'جينز رجالي'),
  ('women-tops', 'بلوزات حريمي'), ('women-dresses', 'فساتين'), ('women-jeans', 'جينز حريمي'),
  ('women-jackets', 'جواكت حريمي'),
  ('sneakers', 'سنيكرز'), ('formal-shoes', 'أحذية كلاسيك'), ('heels', 'كعب عالي'),
  ('handbags', 'شنط يد'), ('backpacks', 'شنط ظهر'), ('crossbody', 'شنط كروس'),
  ('watches', 'ساعات'), ('sunglasses', 'نظارات شمس'), ('belts', 'أحزمة'), ('wallets', 'محافظ')
) as v(slug, ar)
where c.slug = v.slug and c.name_ar is distinct from v.ar;

insert into public.inventory_locations (code, warehouse, zone, capacity) values
  ('WH1-INTAKE', 'WH1', 'intake', 500),
  ('WH1-STUDIO', 'WH1', 'studio', 100),
  ('WH1-A-01',   'WH1', 'A', 200),
  ('WH1-A-02',   'WH1', 'A', 200),
  ('WH1-LUX-01', 'WH1', 'vault', 50),
  ('WH1-OUT',    'WH1', 'dispatch', 300)
on conflict (code) do nothing;
