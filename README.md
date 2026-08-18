# Tutor Scheduler

Онлайн-расписание для репетитора. Уроки длятся 60 или 90 минут, вход выполняется через Supabase Auth.

## Локальный запуск

```bash
npm install
npm run dev
```

## Проверка

```bash
npm test
npm run build
```

## Supabase

1. Создай проект в Supabase.
2. Открой SQL Editor и выполни `supabase/schema.sql`.
3. Скопируй `.env.example` в `.env.local`.
4. Заполни:

```bash
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
```

После перезапуска dev-сервера приложение перейдет из локального режима в онлайн-сохранение.

Для существующего проекта перед публикацией обновлённого клиента повторно выполни актуальный `supabase/schema.sql` в SQL Editor. Скрипт идемпотентно добавит длительность и зафиксированную цену старым урокам, а повторный запуск не перезапишет уже сохранённые цены.

После применения схемы проверь распределение длительности и цены read-only запросом:

```sql
select duration_minutes, base_price_kopecks, count(*)
from public.lessons
group by duration_minutes, base_price_kopecks;
```

Затем проверь, нет ли в существующих данных уроков, выходящих за 21:00:

```sql
select id, lesson_date, lesson_time, duration_minutes
from public.lessons
where lesson_date + lesson_time + make_interval(mins => duration_minutes) > lesson_date + time '21:00';
```

## Публичная ссылка на расписание

Перед развёртыванием этой функции выполни полный актуальный `supabase/schema.sql` в Supabase SQL Editor. Разворачивай фронтенд только после того, как в проекте существуют все три RPC-функции.

1. Войди как редактор, открой «Поделиться расписанием» и скопируй ссылку.
2. Проверь ссылку в приватном окне браузера.
3. Один раз обнови ссылку и убедись, что старая показывает «Ссылка больше не действует».
4. Никогда не вставляй токен ссылки в логи, задачи или скриншоты, предназначенные для публичного доступа.

После первого открытия диалога редактором выполни read-only проверки:

```sql
select proname, proacl
from pg_proc
where pronamespace = 'public'::regnamespace
  and proname in (
    'get_public_schedule_week',
    'get_or_create_public_schedule_share',
    'rotate_public_schedule_share'
  )
order by proname;

select count(*) as active_links
from public.schedule_shares
where revoked_at is null;
```

Ожидаемый результат: перечислены все три функции, а `active_links = 1`.

## Авторизация

1. В Supabase открой Authentication -> Users.
2. Создай пользователя с email и паролем.
3. Используй этот email и пароль на экране входа.

Правила в `supabase/schema.sql` разрешают читать и менять расписание только пользователям с активной Supabase-сессией.
