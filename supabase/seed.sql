-- Demo seed: 1 admin, 3 writers, 12 readers, 6 submissions in different states,
-- and one complete sample report. Every account's password: password123
-- NOTE: demo texts are shorter than the 3,000-word minimum on purpose (inserted
-- directly, bypassing create_submission validation) to keep the seed readable.

-- p_email's local part becomes the username (e.g. noa@petach.local → username "noa").
create or replace function pg_temp.seed_user(p_email text, p_name text, p_birth int, p_read int[], p_write int[])
returns uuid language plpgsql as $$
declare uid uuid := gen_random_uuid(); uname text := split_part(p_email, '@', 1);
begin
  p_email := public.auth_email_for(uname);
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', p_email,
    extensions.crypt('password123', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', jsonb_build_object('display_name', p_name, 'username', uname),
    now() - interval '30 days', now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), uid, uid::text, jsonb_build_object('sub', uid::text, 'email', p_email, 'email_verified', true),
    'email', now(), now(), now());
  update public.profiles set display_name = p_name, birth_year = p_birth, read_genres = p_read,
    write_genres = p_write, onboarded_at = now() - interval '30 days', created_at = now() - interval '30 days'
  where id = uid;
  insert into public.nda_acceptances (user_id, scope, ip) values (uid, 'signup', '127.0.0.1');
  insert into public.credit_transactions (user_id, amount, reason, note, created_at)
  values (uid, 5, 'welcome', 'קרדיטי פתיחה', now() - interval '30 days');
  return uid;
end $$;

create or replace function pg_temp.seed_submission(
  p_author uuid, p_title text, p_genre text, p_blurb text, p_question text,
  p_status submission_status, p_created interval, p_paragraphs text[]
) returns uuid language plpgsql as $$
declare sid uuid; words int;
begin
  select sum(public.count_words(p)) into words from unnest(p_paragraphs) p;
  insert into public.submissions (author_id, title, genre_id, audience, blurb, key_question, word_count, paragraph_count,
    package_id, panel_size, credit_cost, status, created_at, approved_at, deadline_at)
  values (p_author, p_title, (select id from public.genres where slug = p_genre), 'מבוגרים', p_blurb, p_question,
    words, array_length(p_paragraphs, 1), 1, 5, 5, p_status, now() - p_created,
    case when p_status in ('in_reading', 'report_ready') then now() - p_created + interval '2 hours' end,
    case when p_status in ('in_reading', 'report_ready') then now() - p_created + interval '7 days 2 hours' end)
  returning id into sid;
  insert into public.submission_paragraphs (submission_id, idx, body)
  select sid, (ord - 1)::int, p from unnest(p_paragraphs) with ordinality t(p, ord);
  insert into public.credit_transactions (user_id, amount, reason, ref_id, note, created_at)
  values (p_author, -5, 'submission', sid, p_title, now() - p_created);
  return sid;
end $$;

create or replace function pg_temp.seed_read(
  p_sub uuid, p_reader uuid, p_continue text, p_ratings int[], p_about text, p_strong text, p_weak text,
  p_key text, p_note text, p_dropoff int, p_scroll int, p_minutes int, p_helpful boolean default null
) returns uuid language plpgsql as $$
declare aid uuid; s public.submissions;
begin
  select * into s from public.submissions where id = p_sub;
  insert into public.reading_assignments (submission_id, reader_id, status, claimed_at, expires_at, completed_at,
    nda_accepted_at, first_opened_at, max_scroll_pct, active_seconds)
  values (p_sub, p_reader, 'completed', s.approved_at + interval '3 hours', s.approved_at + interval '51 hours',
    s.approved_at + interval '20 hours', s.approved_at + interval '3 hours', s.approved_at + interval '3 hours',
    p_scroll, p_minutes * 60)
  returning id into aid;
  insert into public.nda_acceptances (user_id, scope, submission_id, ip) values (p_reader, 'submission', p_sub, '127.0.0.1');
  insert into public.access_logs (user_id, submission_id, action, ip, created_at) values (p_reader, p_sub, 'open', '127.0.0.1', s.approved_at + interval '3 hours');
  insert into public.responses (assignment_id, submission_id, template_id, answers, continue_answer, helpful, rated_at, created_at)
  values (aid, p_sub, 1, jsonb_build_object(
      'continue', p_continue,
      'ratings', jsonb_build_object('hook', p_ratings[1], 'voice', p_ratings[2], 'clarity', p_ratings[3], 'protagonist', p_ratings[4], 'pace', p_ratings[5]),
      'about', p_about, 'strongest', p_strong, 'weakest', p_weak, 'key_answer', p_key, 'note', p_note),
    p_continue::continue_answer, p_helpful, case when p_helpful is not null then now() end, s.approved_at + interval '20 hours');
  if p_dropoff is not null then
    insert into public.dropoff_marks (assignment_id, paragraph_idx) values (aid, p_dropoff);
  end if;
  update public.submissions set readers_completed = readers_completed + 1 where id = p_sub;
  insert into public.credit_transactions (user_id, amount, reason, ref_id, note, created_at)
  values (p_reader, 1, 'reading', p_sub, 'קריאה ושאלון', s.approved_at + interval '20 hours');
  if p_helpful then
    insert into public.credit_transactions (user_id, amount, reason, ref_id, note) values (p_reader, 1, 'helpful_bonus', p_sub, 'הכותב/ת דירג/ה את הביקורת כמועילה');
    update public.profiles set reputation = reputation + 1 where id = p_reader;
  elsif p_helpful = false then
    update public.profiles set reputation = reputation - 1 where id = p_reader;
  end if;
  return aid;
end $$;

create or replace function pg_temp.hl(p_assignment uuid, p_idx int, p_quote text, p_reaction reaction, p_note text default null)
returns void language plpgsql as $$
declare body text; pos int;
begin
  select sp.body into body from public.submission_paragraphs sp
  join public.reading_assignments a on a.submission_id = sp.submission_id
  where a.id = p_assignment and sp.idx = p_idx;
  pos := strpos(body, p_quote) - 1;
  if pos < 0 then raise exception 'quote not found: %', p_quote; end if;
  insert into public.highlights (assignment_id, paragraph_idx, start_offset, end_offset, quote, reaction, note)
  values (p_assignment, p_idx, pos, pos + char_length(p_quote), p_quote, p_reaction, p_note);
end $$;

do $$
declare
  admin uuid; noa uuid; yoav uuid; miri uuid;
  r uuid[] := '{}';
  s1 uuid; s2 uuid; s3 uuid; s4 uuid; s5 uuid; s6 uuid;
  a1 uuid; a2 uuid; a3 uuid; a4 uuid; a5 uuid;
  g_lit int := (select id from public.genres where slug = 'literary');
  g_thr int := (select id from public.genres where slug = 'thriller');
  g_rom int := (select id from public.genres where slug = 'romance');
  g_fan int := (select id from public.genres where slug = 'fantasy-scifi');
  g_his int := (select id from public.genres where slug = 'historical');
  g_mem int := (select id from public.genres where slug = 'memoir');
begin
  admin := pg_temp.seed_user('admin@petach.local', 'צוות פתיח', 1985, '{}', '{}');
  update public.profiles set role = 'admin' where id = admin;

  noa  := pg_temp.seed_user('noa@petach.local',  'נועה ברק',   1988, array[g_thr, g_fan], array[g_lit, g_rom]);
  yoav := pg_temp.seed_user('yoav@petach.local', 'יואב שחר',   1979, array[g_lit, g_his], array[g_thr, g_mem]);
  miri := pg_temp.seed_user('miri@petach.local', 'מירי אלון',  1993, array[g_lit, g_rom], array[g_fan, g_his]);
  -- writers need extra pilot credits for their second submission
  insert into public.credit_transactions (user_id, amount, reason, note, created_by)
  select u, 5, 'admin_adjust', 'קרדיטי פיילוט', admin from unnest(array[noa, yoav, miri]) u;

  r := r || pg_temp.seed_user('reader1@petach.local',  'דנה',      1990, array[g_lit, g_thr, g_fan, g_mem], '{}');
  r := r || pg_temp.seed_user('reader2@petach.local',  'אורי',     1985, array[g_lit, g_thr, g_his], '{}');
  r := r || pg_temp.seed_user('reader3@petach.local',  'שירה',     1998, array[g_lit, g_rom, g_fan], '{}');
  r := r || pg_temp.seed_user('reader4@petach.local',  'עומר',     1992, array[g_thr, g_fan, g_lit], '{}');
  r := r || pg_temp.seed_user('reader5@petach.local',  'מאיה',     1987, array[g_lit, g_mem, g_his, g_thr], '{}');
  r := r || pg_temp.seed_user('reader6@petach.local',  'איתי',     1995, array[g_fan, g_thr], '{}');
  r := r || pg_temp.seed_user('reader7@petach.local',  'רוני',     1983, array[g_lit, g_rom, g_mem], '{}');
  r := r || pg_temp.seed_user('reader8@petach.local',  'גל',       2000, array[g_fan, g_thr, g_lit], '{}');
  r := r || pg_temp.seed_user('reader9@petach.local',  'תמר',      1976, array[g_lit, g_his, g_mem], '{}');
  r := r || pg_temp.seed_user('reader10@petach.local', 'אביב',     1991, array[g_thr, g_fan, g_rom], '{}');
  r := r || pg_temp.seed_user('reader11@petach.local', 'הדס',      1989, array[g_lit, g_fan, g_mem, g_thr], '{}');
  r := r || pg_temp.seed_user('reader12@petach.local', 'נדב',      1994, '{}', '{}'); -- empty = all genres

  -- 1) Full sample report (5/5)
  s1 := pg_temp.seed_submission(noa, 'הבית ברחוב הנביאים', 'literary',
    'אלה חוזרת לירושלים אחרי עשרים שנה כדי לפנות את דירת אמה, ומגלה שהדירה שמרה סוד שהמשפחה כולה בחרה לשכוח.',
    'האם אלה, הגיבורה, מרגישה לכם אמינה — או מרוחקת מדי?', 'in_reading', interval '12 days', array[
    'המפתח עדיין היה מתחת לעציץ הגרניום, כאילו עשרים שנה הן רק הפסקה ארוכה בין שתי שיחות. אלה עמדה מול הדלת הירוקה ברחוב הנביאים וספרה את הסדקים בצבע, כמו שספרה אותם כשהייתה בת שמונה וחיכתה שאמא תחזור מהשוק.',
    'בפנים היה ריח של נפטלין ושל משהו מתוק ורקוב, אולי תפוחים ששכחו בקערה. התריסים היו מוגפים, והאור נכנס בפסים דקים שחתכו את הסלון לפרוסות. על השולחן חיכתה ערימת מכתבים שאיש לא פתח, והעליון שבהם היה ממוען אליה.',
    'היא לא פתחה אותו. היא הניחה את התיק על הכיסא של אבא, זה שאיש לא ישב עליו מאז שהלך, ופתחה את החלון. ירושלים נכנסה פנימה בבת אחת: צופרים, פעמונים, מישהו צועק למישהו אחר שישכח מזה כבר.',
    'אחיה, גדי, הבטיח שיגיע בעשר. בעשר וחצי הגיעה ממנו הודעה: "תתחילי בלעדיי, אני תקוע." אלה חייכה בלי שמחה. גדי היה תקוע כבר עשרים שנה, מאז הלילה שבו אמא נעלה את עצמה בחדר האחורי ולא יצאה ממנו שלושה ימים.',
    'היא התחילה מהמטבח, כי מטבח הוא מקום שאפשר לפנות בלי לחשוב. צנצנות ריבה עם תוויות בכתב היד של אמא — "שזיפים 2003", "חבושים, לא לגעת" — סירים שחורים מפיח, וקופסת פח של עוגיות שבתוכה, במקום עוגיות, היו קבלות מסודרות לפי שנים.',
    'בצהריים היא ישבה על הרצפה עם כוס תה ובדקה את הקבלות אחת אחת. רוב הקבלות היו רגילות לגמרי: חשמל, ארנונה, תיקון מקרר. אבל בין 1998 ל-2001 הופיעה כל חודש קבלה על אותו סכום, 400 שקל, ממשרד עורכי דין ברחוב יפו.',
    'הטלפון רטט. אמה, הבת שלה, שאלה מתל אביב אם הכול בסדר, ואם היא אוכלת. אלה ענתה שכן ושכן, ושלחה תמונה של צנצנת החבושים. "סבתא הייתה מוזרה," כתבה אמה, ואחר כך הוסיפה לב, כאילו כדי לרכך.',
    'משרד עורכי הדין ברחוב יפו כבר לא היה קיים. אלה גילתה את זה תוך שתי דקות של חיפוש, וגם שהשותף הבכיר מת לפני שש שנים. היא כתבה את שמו על גב אחת הקבלות, ואז מחקה, ואז כתבה שוב.',
    'החדר האחורי היה נעול. כמובן שהיה נעול. אלה עמדה מולו זמן רב מדי, היד על הידית הקרה, ושמעה את עצמה נושמת. כשהייתה ילדה היא האמינה שבחדר הזה גרה מפלצת. כשגדלה הבינה שהמפלצת גרה בתוך אמא, ושהחדר רק נתן לה מקום לשבת.',
    'המפתח לא היה בצרור. לא מתחת לשטיח, לא בקופסת התכשיטים, לא בכיס המעיל התלוי בכניסה. אלה חיפשה שעה, ואז עוד שעה, ואז התיישבה על המדרגה וצחקה עד שכאבה לה הבטן, כי זה היה כל כך דומה לאמא להשאיר לה חידה.',
    'גדי הגיע בשש, עם שקית בורקס ופרצוף של מי שהגיע בזמן. הוא ראה את הקבלות על הרצפה ואת השם הכתוב והמחוק, ומשהו בפניו נסגר, כמו תריס. "תעזבי את זה," אמר. "זה לא קשור לדירה."',
    '"אז למה זה כאן?" שאלה. גדי לא ענה. הוא נכנס למטבח, פתח את הברז ונתן למים לזרום הרבה אחרי שהכוס כבר התמלאה. אלה הכירה את התנועה הזאת. אבא היה עושה בדיוק אותו דבר, כשלא רצה שישמעו אותו בוכה.',
    'באותו לילה היא ישנה במיטה של ילדותה, מתחת לשמיכה שהריחה מארון. בשתיים בלילה היא התעוררה מרעש: צעדים, או אולי רק הבניין מתיישב לתוך עצמו. היא שכבה בשקט והקשיבה. מהחדר האחורי, הנעול, נשמע דבר שאי אפשר היה לטעות בו — מישהו מזיז כיסא.',
    'אלה לא קמה. היא שכבה עד הבוקר, עיניים פקוחות, וחשבה על כך שעשרים שנה היא סיפרה לעצמה שהיא עזבה כי רצתה לחיות. עכשיו, בחושך, היא ידעה את האמת: היא עזבה כי פחדה לדעת מה יש מאחורי הדלת הזאת. והדלת, מסתבר, עדיין חיכתה לה.'
  ]);
  a1 := pg_temp.seed_read(s1, r[1], 'yes', array[5,4,4,4,4],
    'אישה שחוזרת לבית של אמה ומגלה סוד משפחתי שקשור לחדר הנעול.',
    'הסצנה עם הברז של גדי — הבנתי בבת אחת את כל המשפחה בלי שאף אחד אמר מילה.',
    'החיפוש אחרי המשרד ברחוב יפו קצת יבש, הרגיש כמו מידע שצריך לעבור.',
    'כן, מאוד. דווקא הריחוק שלה משכנע — היא אדם שהתאמן שנים לא להרגיש.',
    'הקול של הספר יפהפה ומדויק, הפרטים הקטנים (צנצנת החבושים, הקבלות לפי שנים) עושים את כל העבודה. הייתי שמחה לקצת יותר רגע של חום בין אלה לבת שלה כדי שיהיה לי למה להיאחז. אקרא בשמחה את הפרק הבא.',
    null, 100, 31, true);
  a2 := pg_temp.seed_read(s1, r[2], 'yes', array[4,5,4,3,3],
    'סיפור על אבל, שתיקה משפחתית ועל מה שבוחרים לא לדעת.',
    'הסיום — הכיסא שזז בחדר הנעול. צמרמורת.',
    'האמצע, בין הקבלות לבין החדר, קצת מתמהמה.',
    'אמינה, אבל הייתי רוצה להבין קצת יותר מה היא רוצה עכשיו, בהווה, ולא רק מה היא מפחדת ממנו.',
    'כתיבה בשלה ובטוחה. יש פה ספר. ההערה היחידה שלי היא קצב: בערך באמצע הרגשתי שאני מחכה שמשהו יקרה, ורק הכניסה של גדי החזירה אותי. אפשר לקצר את החיפוש אחרי המפתח או לשלב אותו עם הטלפון של הבת.',
    null, 100, 27, true);
  a3 := pg_temp.seed_read(s1, r[3], 'maybe', array[3,4,3,3,2],
    'בת שחוזרת לפנות דירה ומגלה שאמה שילמה כסף לעורך דין במשך שנים.',
    'התיאור של האור שנכנס בפסים וחותך את הסלון לפרוסות.',
    'החיפוש אחרי המפתח. הבנתי שהיא לא תמצא אותו כבר אחרי פסקה.',
    'קצת מרוחקת. הבנתי אותה בשכל אבל לא הרגשתי איתה.',
    'אני לא בטוחה שהייתי ממשיכה, ולא בגלל שזה לא כתוב טוב — זה כתוב יפה מאוד. פשוט לקח לי הרבה זמן להבין מה השאלה המרכזית של הספר. אם הקבלות או החדר היו מופיעים כבר בעמוד הראשון הייתי נתפסת מהר יותר.',
    6, 100, 22, true);
  a4 := pg_temp.seed_read(s1, r[5], 'no', array[2,4,4,2,2],
    'ספר על טראומה משפחתית ירושלמית.',
    'הפתיחה עם המפתח מתחת לעציץ.',
    'הכול מאוד שקט, לאורך זמן רב. חיכיתי לאירוע.',
    'לא ממש. היא מגיבה לכל דבר בצורה מאופקת מדי, אפילו כשהיא צוחקת זה מרגיש מתואר ולא מורגש.',
    'הקול טוב והעברית יפה, אבל זה לא הז׳אנר שלי כנראה. הרגשתי שהספר מבקש ממני סבלנות לפני שהוא נותן משהו בתמורה, ואיבדתי עניין סביב החדר הנעול. אולי קוראים של פרוזה ספרותית קלאסית יתחברו יותר.',
    9, 70, 15, false);
  a5 := pg_temp.seed_read(s1, r[9], 'yes', array[4,5,5,4,4],
    'אישה שמנסה להבין מה קרה לאמה, ומה קרה לה עצמה כשעזבה.',
    'השורה "המפלצת גרה בתוך אמא, והחדר רק נתן לה מקום לשבת". שורה שנשארת.',
    'ההודעה מהבת הרגישה קצת כמו מילוי.',
    'כן. הריחוק שלה הוא מנגנון הגנה וזה ברור מהטקסט. היא משכנעת.',
    'אחד הפתיחים הטובים שקראתי פה. הייתי ממשיכה מיד. ההצעה היחידה: הקבלות של עורך הדין הן רמז חזק, ואולי כדאי שאלה תגיב אליהן יותר — עכשיו זה מרגיש שהיא מגלה משהו חשוב ונשארת אדישה.',
    null, 100, 34, null);

  perform pg_temp.hl(a1, 11, 'פתח את הברז ונתן למים לזרום', 'love', 'מושלם');
  perform pg_temp.hl(a2, 12, 'מישהו מזיז כיסא', 'surprised');
  perform pg_temp.hl(a3, 1, 'האור נכנס בפסים דקים שחתכו את הסלון לפרוסות', 'love');
  perform pg_temp.hl(a3, 9, 'המפתח לא היה בצרור', 'bored', 'ברור שהיא לא תמצא');
  perform pg_temp.hl(a4, 7, 'משרד עורכי הדין ברחוב יפו כבר לא היה קיים', 'bored');
  perform pg_temp.hl(a5, 8, 'המפלצת גרה בתוך אמא', 'love');
  perform pg_temp.hl(a1, 5, '400 שקל', 'confused', 'למה דווקא הסכום הזה?');
  perform pg_temp.hl(a4, 6, '"סבתא הייתה מוזרה,"', 'confused');

  update public.submissions set status = 'report_ready', report_ready_at = approved_at + interval '3 days' where id = s1;
  insert into public.reports (submission_id, partial, reader_count, generated_at) values (s1, false, 5, now() - interval '9 days');

  -- 2) In reading: 3 completed + 1 claimed
  s2 := pg_temp.seed_submission(yoav, 'שעה אחרי חצות', 'thriller',
    'חוקרת משטרה בחיפה מקבלת שיחה מאדם שמתאר רצח שעוד לא קרה — ומכיר אותה בשמה.',
    null, 'in_reading', interval '2 days', array[
    'השיחה נכנסה בשעה 00:58, ושירן כהן כמעט לא ענתה. היא הייתה בדרך הביתה, הכביש של הכרמל ריק ושחור, והמספר על הצג היה חסוי. אחר כך, כשניסתה לשחזר, היא לא הצליחה להבין מה גרם לה ללחוץ על הירוק.',
    '"שירן," אמר הקול, רגוע כמו של רופא. "בעוד שעה תמות אישה בדירה ברחוב הגפן. את יכולה להגיע בזמן, אבל לא תגיעי." הוא ניתק לפני שהספיקה לשאול איך הוא יודע את שמה.',
    'היא עצרה בצד הדרך. היד שלה רעדה, וזה הרגיז אותה יותר מהשיחה עצמה. שתים עשרה שנה במשטרה, שלוש זירות רצח בשנה האחרונה לבד, והיד שלה רעדה בגלל איזה משוגע עם טלפון.',
    'ברחוב הגפן היו שלושה בניינים. שירן התקשרה למוקד, ביקשה ניידת, ונסעה. השעון בלוח המחוונים הראה 01:14. היא לא האמינה לקול. היא ידעה שהיא לא מאמינה לו. ובכל זאת לחצה על הגז.',
    'בבניין הראשון איש לא ענה. בבניין השני ענתה זקנה בחלוק, שצעקה עליה בערבית ובעברית לסירוגין. בבניין השלישי הדלת בקומה הרביעית הייתה פתוחה, ומבפנים בקע אור כחול של טלוויזיה דולקת בלי קול.',
    'השעה הייתה 01:57. על הספה ישבה אישה בשנות השלושים לחייה, עיניה פקוחות, ידיה מונחות בחיקה כאילו היא מחכה למשהו. היא נשמה. שירן נשמה איתה, לאט, וחשבה שהגיעה בזמן. ואז הטלפון שלה צלצל שוב.'
  ]);
  perform pg_temp.seed_read(s2, r[1], 'yes', array[5,4,4,4,5], 'חוקרת שנגררת למשחק של רוצח שמכיר אותה.', 'השיחה הראשונה.', 'קצת קצר, רציתי עוד.', '',
    'הוק מצוין, קצב מהיר ונכון לז׳אנר. הדמות של שירן מתחילה להתגבש ואני כבר רוצה לדעת מי הקול ולמה הוא בחר דווקא בה. הייתי ממשיכה בלי לחשוב פעמיים.', null, 100, 12);
  perform pg_temp.seed_read(s2, r[4], 'yes', array[4,3,5,3,5], 'מותחן משטרתי עם רוצח שמתקשר מראש.', 'הסצנה בבניין השלישי.', 'הזקנה שצועקת — קצת קלישאה.', '',
    'קריא מאוד, זורם. הקול של המספרת עוד לא ייחודי מספיק בעיניי, הוא דומה להרבה מותחנים אחרים. אבל העלילה מושכת והסיום של הפתיח עושה בדיוק את מה שצריך.', null, 100, 10);
  perform pg_temp.seed_read(s2, r[6], 'maybe', array[4,3,3,3,4], 'חוקרת, רוצח, טלפון.', 'הרגע שהיד שלה רועדת.', 'הקפיצה בין הבניינים מהירה מדי.', '',
    'יש כאן פוטנציאל, אבל הרגשתי שהטקסט רץ מהר מדי בין הבניינים ולא נתן לי לפחד יחד איתה. אם היה עוד רגע אחד של שקט לפני הדלת הפתוחה, המתח היה מכפיל את עצמו.', 4, 100, 9);
  insert into public.reading_assignments (submission_id, reader_id, status, claimed_at, expires_at, nda_accepted_at)
  values (s2, r[8], 'claimed', now() - interval '30 hours', now() + interval '18 hours', now() - interval '30 hours');

  -- 3) In reading, no readers yet (visible in queues)
  s3 := pg_temp.seed_submission(miri, 'מפת הכוכבים של סבתא', 'fantasy-scifi',
    'כשסבתה של תום מתה, היא משאירה לה מפה של שמיים שלא קיימים — ושמיים שמתחילים להופיע מעל תל אביב.',
    'האם עולם הקסם מוצג בבהירות, או שהוא מבלבל מדי בהתחלה?', 'in_reading', interval '1 day', array[
    'סבתא רחל השאירה לי שלושה דברים: מכונת תפירה, חוב בחנות המכולת, ומפה של כוכבים שאף אחד לא ראה אף פעם. המפה הייתה מגולגלת בתוך צינור קרטון, עטופה בגרב צמר, ומתחתיה פתק: "רק כשהירח בצד הלא נכון."',
    'חשבתי שזה עוד אחד המשפטים של סבתא. היא אמרה הרבה משפטים כאלה, על חתולים שיודעים מי ימות ועל לחם שאסור לחתוך בחושך. אמא שלי הייתה מגלגלת עיניים. אני הייתי רושמת אותם במחברת, ליתר ביטחון.',
    'שלושה שבועות אחרי ההלוויה, בלילה של שרב, יצאתי למרפסת לעשן סיגריה שאני לא מעשנת. הירח עמד מעל הים. מעל הים, במערב, איפה שהשמש שוקעת. ישבתי שם עשר דקות שלמות לפני שהבנתי מה לא בסדר בתמונה.',
    'רצתי פנימה, הפכתי את הארון, ומצאתי את הצינור. כשפרשתי את המפה על הרצפה, הכוכבים שעליה זהרו. לא מחזירי אור, לא צבע זרחני. הם זהרו כמו שגחלים זוהרות, מבפנים, ועל אחד מהם הייתה כתובה, בכתב היד של סבתא, המילה "בית".',
    'מעל תל אביב, בפעם הראשונה בחיים שלי, ראיתי את אותו כוכב. הוא לא היה שם אתמול. אני יודעת, כי אתמול בדיוק באותה שעה עמדתי באותה מרפסת ובכיתי על סבתא שלי, והשמיים היו ריקים כמו תמיד.'
  ]);

  -- 4) Pending admin review
  s4 := pg_temp.seed_submission(noa, 'קפה שחור, בלי סוכר', 'romance',
    'בריסטה שמזהה כל לקוח לפי ההזמנה שלו פוגשת אדם שמזמין כל יום משהו אחר.',
    null, 'pending_review', interval '5 hours', array[
    'אני זוכרת אנשים לפי הקפה שלהם. האישה מהבנק היא הפוך דל שומן עם קינמון. הסטודנט עם הקעקוע הוא אספרסו כפול ודמעה של חלב. השוטר שבא כל בוקר בשבע ועשרים הוא נס על חלב, שזה פשע, אבל אני לא שופטת.',
    'הוא הגיע ביום שלישי, והזמין תה. ביום רביעי הזמין קפה קר. ביום חמישי — שוקו. ביום ראשון עמד מולי, הסתכל על הלוח כאילו הוא רואה אותו בפעם הראשונה, ואמר: "תפתיעי אותי." ובזה, בעצם, נגמר השקט שלי.',
    'הכנתי לו קפה שחור בלי סוכר, כי זה מה שאני שותה, ורציתי לראות את הפרצוף שלו. הוא שתה את כל הכוס בלי להתלונן, השאיר טיפ גדול מדי, ובדרך החוצה אמר: "מחר אני מפתיע אותך." לא הבנתי מה זה אומר. מחר הבנתי.'
  ]);

  -- 5) Partial report (3 of 5 by deadline) with refund
  s5 := pg_temp.seed_submission(yoav, 'זיכרונות מהקיבוץ', 'memoir',
    'ילדות בבית הילדים של קיבוץ בגליל בשנות השבעים — בין חופש מוחלט לבדידות שאיש לא דיבר עליה.',
    'האם הטון מאוזן, או שיש בו יותר מדי נוסטלגיה?', 'in_reading', interval '20 days', array[
    'בבית הילדים ישנו ארבעה בחדר, והשומרת הלילית עברה פעם בשעה עם פנס. למדנו לזהות אותה לפי הצעדים: רבקה גררה רגל, צילה זמזמה, ומשה, השומר היחיד, עצר תמיד ליד המיטה שלי ושאל אם אני ער. תמיד אמרתי שלא.',
    'אמא שלי עבדה במטבח, ובכל ארבע אחר הצהריים חיכיתי לה על הספסל מול הבית שלנו. היו לנו שעתיים. שעתיים של קקאו ופרוסה עם ריבה ורדיו שמשמיע שירים בעברית, ואז החזרה לבית הילדים, דרך השביל עם הברושים.',
    'אני לא כועס. אני רוצה שזה יהיה ברור מההתחלה. אני כותב את זה לא כדי לכעוס, אלא כי הבת שלי שאלה אותי פעם למה אני לא נכנס לחדר שלה בלילה, כשהיא בוכה, ולא היה לי מה לענות.',
    'הקיבוץ היה גן עדן לילד בן עשר: פרדסים, בריכה, לולים, חופש ללכת לאן שרוצים. הוא היה גם מקום שבו ילד בן חמש למד שבלילה, אם מפחדים, מחכים לפנס. ושאם הפנס לא בא, מחכים לבוקר.'
  ]);
  perform pg_temp.seed_read(s5, r[5], 'yes', array[4,5,4,4,3], 'ילדות בקיבוץ והמחיר שלה.', 'השאלה של הבת.', 'הפסקה על גן העדן קצת צפויה.', 'מאוזן. הנוסטלגיה תמיד נחתכת ברגע כואב.',
    'כתיבה כנה ומרגשת. הכי חזק בעיניי הוא הרגע שבו המספר מסביר למה הוא כותב — זה נותן לכל הזיכרונות משמעות בהווה. הייתי שמחה לעוד פרטים חושיים מבית הילדים עצמו.', null, 100, 8);
  perform pg_temp.seed_read(s5, r[7], 'maybe', array[3,4,4,3,3], 'זיכרונות ילדות מקיבוץ.', 'הצעדים של השומרים.', 'האמירה "אני לא כועס" הרגישה כמו כעס.', 'יש קצת יותר מדי נוסטלגיה בפסקה האחרונה.',
    'קראתי הרבה ממוארים על ילדות בקיבוץ, וזה כתוב טוב, אבל עוד לא הבנתי מה ייחודי דווקא בסיפור הזה. אם השאלה של הבת היא הציר, אולי כדאי לפתוח בה.', 2, 100, 7);
  perform pg_temp.seed_read(s5, r[9], 'yes', array[5,5,4,5,4], 'אב שמבין שהבדידות של ילדותו עברה גם לבת שלו.', 'הפנס שלא בא.', '—', 'מאוזן מאוד.',
    'הפסקה האחרונה שברה לי את הלב. הפשטות של המשפטים היא הכוח הגדול שלהם — אל תשנה את זה. הייתי ממשיכה לקרוא בשמחה ואמליץ על הספר לחברים כשייצא.', null, 100, 9);
  update public.submissions set deadline_at = now() - interval '13 days' where id = s5;
  perform public.finalize_submission(s5, true);
  update public.reports set generated_at = now() - interval '13 days' where submission_id = s5;
  update public.submissions set report_ready_at = now() - interval '13 days' where id = s5;

  -- 6) Rejected (refunded)
  s6 := pg_temp.seed_submission(miri, 'המכתב האחרון', 'historical',
    'יפו, 1921. מכתב שלא נשלח מעולם.', null, 'pending_review', interval '6 days', array[
    'יפו, אביב 1921. הים היה שקט באותו בוקר.'
  ]);
  update public.submissions set status = 'rejected', reject_reason = 'הטקסט שהועלה קצר מאוד ונראה כמו טיוטה חלקית. נשמח לקבל את הפתיח המלא.' where id = s6;
  insert into public.credit_transactions (user_id, amount, reason, ref_id, note, created_by)
  values (miri, 5, 'refund', s6, 'החזר — הפתיח לא אושר', admin);
  insert into public.admin_audit_log (admin_id, action, target_table, target_id, before, after, reason, created_at)
  values (admin, 'submission.reject', 'submissions', s6::text, '{"status":"pending_review"}', '{"status":"rejected"}', 'טקסט חלקי', now() - interval '5 days'),
         (admin, 'submission.approve', 'submissions', s1::text, '{"status":"pending_review"}', '{"status":"in_reading"}', null, now() - interval '12 days'),
         (admin, 'credits.adjust', 'profiles', noa::text, '{"credit_balance":0}', '{"credit_balance":5,"amount":5}', 'קרדיטי פיילוט', now() - interval '20 days');

  -- the finalize above enqueued an email; seed shouldn't send it
  delete from public.email_outbox;
end $$;
