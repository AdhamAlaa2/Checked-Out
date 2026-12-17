-- Arabic display names for the seeded taxonomy (used when the visitor picks Arabic).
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
