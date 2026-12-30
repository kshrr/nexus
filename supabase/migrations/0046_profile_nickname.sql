-- What the student asks to be called. The full name entered at sign-up stays as it is (the
-- portfolio and the account page use it); the greeting and the chat use the nickname.
alter table public.profiles
  add column if not exists nickname text
  check (nickname is null or char_length(btrim(nickname)) between 1 and 40);

comment on column public.profiles.nickname is
  'What the student wants to be called in greetings and in chat. Optional; falls back to the first name.';
