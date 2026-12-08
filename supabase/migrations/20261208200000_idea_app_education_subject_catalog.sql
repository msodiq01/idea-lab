-- IDEA LAB Education: public, curated subject taxonomy.
-- Public catalogue metadata only. No user profiles, contact details, or enrolment data.
-- Repository draft only; do not apply to production without review and authorization.

begin;

create table if not exists idea_app.education_subject_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name_uz text not null,
  name_ru text not null,
  name_en text not null,
  description_uz text not null default '',
  description_ru text not null default '',
  description_en text not null default '',
  icon_key text not null,
  sort_order smallint not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint education_subject_categories_slug
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 64),
  constraint education_subject_categories_names
    check (
      char_length(trim(name_uz)) between 2 and 100
      and char_length(trim(name_ru)) between 2 and 100
      and char_length(trim(name_en)) between 2 and 100
    ),
  constraint education_subject_categories_descriptions
    check (
      char_length(description_uz) <= 500
      and char_length(description_ru) <= 500
      and char_length(description_en) <= 500
    ),
  constraint education_subject_categories_icon
    check (icon_key in ('calculator','languages','code','scale','palette','briefcase')),
  constraint education_subject_categories_order
    check (sort_order between 0 and 1000)
);

create table if not exists idea_app.education_subjects (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null
    references idea_app.education_subject_categories(id) on delete restrict,
  slug text not null,
  name_uz text not null,
  name_ru text not null,
  name_en text not null,
  description_uz text not null default '',
  description_ru text not null default '',
  description_en text not null default '',
  sort_order smallint not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint education_subjects_category_slug unique (category_id, slug),
  constraint education_subjects_slug
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 64),
  constraint education_subjects_names
    check (
      char_length(trim(name_uz)) between 2 and 100
      and char_length(trim(name_ru)) between 2 and 100
      and char_length(trim(name_en)) between 2 and 100
    ),
  constraint education_subjects_descriptions
    check (
      char_length(description_uz) <= 500
      and char_length(description_ru) <= 500
      and char_length(description_en) <= 500
    ),
  constraint education_subjects_order
    check (sort_order between 0 and 1000)
);

create index if not exists education_subject_categories_active_order_idx
  on idea_app.education_subject_categories (sort_order, name_uz)
  where is_active = true;
create index if not exists education_subjects_active_order_idx
  on idea_app.education_subjects (category_id, sort_order, name_uz)
  where is_active = true;

alter table idea_app.education_subject_categories enable row level security;
alter table idea_app.education_subjects enable row level security;

drop policy if exists education_subject_categories_public_read
  on idea_app.education_subject_categories;
create policy education_subject_categories_public_read
  on idea_app.education_subject_categories
  for select to anon, authenticated
  using (is_active = true);

drop policy if exists education_subjects_public_read
  on idea_app.education_subjects;
create policy education_subjects_public_read
  on idea_app.education_subjects
  for select to anon, authenticated
  using (
    is_active = true
    and exists (
      select 1
        from idea_app.education_subject_categories c
       where c.id = category_id
         and c.is_active = true
    )
  );

revoke all on table idea_app.education_subject_categories from public, anon, authenticated;
revoke all on table idea_app.education_subjects from public, anon, authenticated;
grant usage on schema idea_app to anon, authenticated;

grant select (
  id, slug, name_uz, name_ru, name_en,
  description_uz, description_ru, description_en,
  icon_key, sort_order, is_active
) on idea_app.education_subject_categories to anon, authenticated;

grant select (
  id, category_id, slug, name_uz, name_ru, name_en,
  description_uz, description_ru, description_en,
  sort_order, is_active
) on idea_app.education_subjects to anon, authenticated;

insert into idea_app.education_subject_categories (
  slug, name_uz, name_ru, name_en,
  description_uz, description_ru, description_en,
  icon_key, sort_order
) values
  ('exact-sciences', 'Aniq va tabiiy fanlar', 'Точные и естественные науки', 'Exact and natural sciences',
   'Matematika, tabiiy fanlar va mantiqiy fikrlash.', 'Математика, естественные науки и логическое мышление.', 'Mathematics, natural sciences, and logical thinking.', 'calculator', 10),
  ('languages', 'Tillar', 'Языки', 'Languages',
   'Ona tili va xorijiy tillarni o‘rganish.', 'Изучение родного и иностранных языков.', 'Learning native and foreign languages.', 'languages', 20),
  ('it-technology', 'IT va texnologiya', 'ИТ и технологии', 'IT and technology',
   'Dasturlash, raqamli savodxonlik va zamonaviy texnologiyalar.', 'Программирование, цифровая грамотность и современные технологии.', 'Programming, digital literacy, and modern technologies.', 'code', 30),
  ('social-humanities', 'Ijtimoiy-gumanitar fanlar', 'Общественные и гуманитарные науки', 'Social sciences and humanities',
   'Tarix, huquq, iqtisod va jamiyatni o‘rganish.', 'История, право, экономика и изучение общества.', 'History, law, economics, and society.', 'scale', 40),
  ('creative-design', 'Ijod va dizayn', 'Творчество и дизайн', 'Creative arts and design',
   'Dizayn, media va ijodiy mahorat.', 'Дизайн, медиа и творческие навыки.', 'Design, media, and creative skills.', 'palette', 50),
  ('professional-skills', 'Kasbiy va amaliy ko‘nikmalar', 'Профессиональные и практические навыки', 'Professional and practical skills',
   'Ish, loyiha va kundalik faoliyat uchun amaliy ko‘nikmalar.', 'Практические навыки для работы, проектов и повседневной деятельности.', 'Practical skills for work, projects, and everyday activities.', 'briefcase', 60)
on conflict (slug) do update set
  name_uz = excluded.name_uz,
  name_ru = excluded.name_ru,
  name_en = excluded.name_en,
  description_uz = excluded.description_uz,
  description_ru = excluded.description_ru,
  description_en = excluded.description_en,
  icon_key = excluded.icon_key,
  sort_order = excluded.sort_order,
  updated_at = now();

insert into idea_app.education_subjects (
  category_id, slug, name_uz, name_ru, name_en,
  description_uz, description_ru, description_en, sort_order
)
select c.id, v.slug, v.name_uz, v.name_ru, v.name_en,
       v.description_uz, v.description_ru, v.description_en, v.sort_order
  from (values
    ('exact-sciences','mathematics','Matematika','Математика','Mathematics','Matematik tafakkur va masalalar.','Математическое мышление и задачи.','Mathematical thinking and problem solving.',10),
    ('exact-sciences','physics','Fizika','Физика','Physics','Tabiat qonunlari va fizik hodisalar.','Законы природы и физические явления.','Laws of nature and physical phenomena.',20),
    ('exact-sciences','chemistry','Kimyo','Химия','Chemistry','Moddalar va kimyoviy jarayonlar.','Вещества и химические процессы.','Substances and chemical processes.',30),
    ('exact-sciences','biology','Biologiya','Биология','Biology','Tirik tabiat va biologik tizimlar.','Живая природа и биологические системы.','Living nature and biological systems.',40),
    ('exact-sciences','statistics','Statistika','Статистика','Statistics','Ma’lumotlar tahlili va ehtimollar.','Анализ данных и вероятности.','Data analysis and probability.',50),
    ('languages','uzbek-language','O‘zbek tili','Узбекский язык','Uzbek language','O‘zbek tili va nutq madaniyati.','Узбекский язык и культура речи.','Uzbek language and communication.',10),
    ('languages','english-language','Ingliz tili','Английский язык','English language','Ingliz tili va xalqaro muloqot.','Английский язык и международное общение.','English language and international communication.',20),
    ('languages','russian-language','Rus tili','Русский язык','Russian language','Rus tili va amaliy muloqot.','Русский язык и практическое общение.','Russian language and practical communication.',30),
    ('languages','turkish-language','Turk tili','Турецкий язык','Turkish language','Turk tili va madaniyati.','Турецкий язык и культура.','Turkish language and culture.',40),
    ('languages','arabic-language','Arab tili','Арабский язык','Arabic language','Arab tili asoslari va muloqot.','Основы арабского языка и общение.','Arabic language foundations and communication.',50),
    ('it-technology','programming','Dasturlash','Программирование','Programming','Dasturlash asoslari va algoritmlar.','Основы программирования и алгоритмы.','Programming foundations and algorithms.',10),
    ('it-technology','web-development','Web dasturlash','Веб-разработка','Web development','Veb-sayt va ilovalar yaratish.','Создание веб-сайтов и приложений.','Building websites and applications.',20),
    ('it-technology','data-analysis','Ma’lumotlar tahlili','Анализ данных','Data analysis','Ma’lumotlarni tushunish va tahlil qilish.','Понимание и анализ данных.','Understanding and analyzing data.',30),
    ('it-technology','ai-literacy','Sun’iy intellekt savodxonligi','Грамотность в области ИИ','AI literacy','Sun’iy intellektdan mas’uliyatli foydalanish asoslari.','Основы ответственного использования ИИ.','Foundations of responsible AI use.',40),
    ('it-technology','digital-skills','Raqamli ko‘nikmalar','Цифровые навыки','Digital skills','Raqamli vositalar bilan samarali ishlash.','Эффективная работа с цифровыми инструментами.','Working effectively with digital tools.',50),
    ('social-humanities','history','Tarix','История','History','Tarixiy davrlar va manbalar.','Исторические эпохи и источники.','Historical periods and sources.',10),
    ('social-humanities','law','Huquq','Право','Law','Huquqiy bilim va fuqarolik savodxonligi.','Правовые знания и гражданская грамотность.','Legal knowledge and civic literacy.',20),
    ('social-humanities','economics','Iqtisodiyot','Экономика','Economics','Iqtisodiy fikrlash va bozorlar.','Экономическое мышление и рынки.','Economic thinking and markets.',30),
    ('social-humanities','public-administration','Davlat boshqaruvi','Государственное управление','Public administration','Davlat va jamoat boshqaruvi asoslari.','Основы государственного и общественного управления.','Foundations of public and civic administration.',40),
    ('social-humanities','geography','Geografiya','География','Geography','Hududlar, tabiat va aholi.','Территории, природа и население.','Regions, nature, and populations.',50),
    ('creative-design','graphic-design','Grafik dizayn','Графический дизайн','Graphic design','Vizual kommunikatsiya va grafika.','Визуальная коммуникация и графика.','Visual communication and graphics.',10),
    ('creative-design','ui-ux-design','UI/UX dizayn','UI/UX-дизайн','UI/UX design','Raqamli mahsulotlar tajribasi va interfeysi.','Опыт и интерфейсы цифровых продуктов.','Digital product experience and interfaces.',20),
    ('creative-design','video-production','Video ishlab chiqarish','Видеопроизводство','Video production','Video rejalash, suratga olish va montaj.','Планирование, съёмка и монтаж видео.','Video planning, filming, and editing.',30),
    ('creative-design','photography','Fotografiya','Фотография','Photography','Tasvir yaratish va fotografiya asoslari.','Создание изображений и основы фотографии.','Image-making and photography foundations.',40),
    ('creative-design','creative-writing','Ijodiy yozuv','Творческое письмо','Creative writing','Matn va ijodiy hikoya yozish.','Создание текстов и историй.','Writing and creative storytelling.',50),
    ('professional-skills','communication','Muloqot ko‘nikmalari','Навыки общения','Communication skills','Aniq va samarali muloqot.','Ясное и эффективное общение.','Clear and effective communication.',10),
    ('professional-skills','project-management','Loyiha boshqaruvi','Управление проектами','Project management','Loyihani rejalash va muvofiqlashtirish.','Планирование и координация проектов.','Planning and coordinating projects.',20),
    ('professional-skills','entrepreneurship','Tadbirkorlik','Предпринимательство','Entrepreneurship','Biznes g‘oya va tadbirkorlik asoslari.','Бизнес-идеи и основы предпринимательства.','Business ideas and entrepreneurship foundations.',30),
    ('professional-skills','financial-literacy','Moliyaviy savodxonlik','Финансовая грамотность','Financial literacy','Shaxsiy budjet va moliyaviy qarorlar asoslari.','Основы личного бюджета и финансовых решений.','Personal budgeting and financial decision foundations.',40),
    ('professional-skills','office-tools','Ofis dasturlari','Офисные программы','Office software','Hujjatlar, jadvallar va taqdimotlar bilan ishlash.','Работа с документами, таблицами и презентациями.','Working with documents, spreadsheets, and presentations.',50)
  ) as v(category_slug, slug, name_uz, name_ru, name_en, description_uz, description_ru, description_en, sort_order)
  join idea_app.education_subject_categories c on c.slug = v.category_slug
on conflict (category_id, slug) do update set
  name_uz = excluded.name_uz,
  name_ru = excluded.name_ru,
  name_en = excluded.name_en,
  description_uz = excluded.description_uz,
  description_ru = excluded.description_ru,
  description_en = excluded.description_en,
  sort_order = excluded.sort_order,
  updated_at = now();

comment on table idea_app.education_subject_categories is
  'Curated public Education & Science subject categories. Public read-only; managed through reviewed migrations/admin workflow.';
comment on table idea_app.education_subjects is
  'Curated public subjects linked to categories. Only active subjects in active categories are publicly visible; no user data is stored.';

commit;
