-- More subjects students sit, so a school report card or result slip can be read in full.
-- Religious-stream and school subjects (Al-Syariah, Usul Al-Din, Pendidikan Jasmani dan Kesihatan, ...)
-- were missing, so those lines could not be saved. Domains are the existing coarse groups.
insert into public.subjects (code, name, domain, is_core) values
  ('PJPK',                  'Pendidikan Jasmani dan Pendidikan Kesihatan', 'humanities', false),
  ('AL_SYARIAH',            'Pendidikan Syariah Islamiah',                 'religious',  false),
  ('USUL_DIN',              'Usul Al-Din',                                 'religious',  false),
  ('TASAWWUR',              'Tasawwur Islam',                              'religious',  false),
  ('AL_QURAN_SUNNAH',       'Pendidikan Al-Quran dan As-Sunnah',           'religious',  false),
  ('KESUSASTERAAN_MELAYU',  'Kesusasteraan Melayu',                        'languages',  false),
  ('LITERATURE_ENGLISH',    'Literature in English',                       'languages',  false)
on conflict (code) do update
  set name = excluded.name, domain = excluded.domain, is_core = excluded.is_core;
