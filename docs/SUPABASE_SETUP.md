# Supabase 設定

1. 建立專案，於 Project Settings → API 取得 `Project URL` 與 `anon public key`。
2. SQL Editor 執行：

```sql
create table scores (
  id uuid primary key default gen_random_uuid(),
  ticker text not null,
  nickname text not null,
  score int not null check (score >= 0 and score <= 1000000),
  distance int not null default 0,
  finished bool not null default false,
  created_at timestamptz default now()
);
alter table scores enable row level security;

-- 任何人可讀
create policy "read all" on scores for select using (true);
-- 任何人可新增（基本款；嚴格防弊需後端驗證）
create policy "insert any" on scores for insert with check (
  char_length(nickname) between 1 and 12 and score >= 0
);
```

3. 把 URL 與 anon key 填入 `js/config.js`。
